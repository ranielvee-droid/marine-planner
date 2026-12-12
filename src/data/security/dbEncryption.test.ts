import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/data/platform/capacitor', () => ({ isAndroid: vi.fn(() => false), isNative: vi.fn(() => false) }))
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {
    isSecretStored: vi.fn(),
    setEncryptionSecret: vi.fn(),
    changeEncryptionSecret: vi.fn(),
    isDatabaseEncrypted: vi.fn(),
  },
}))

import { CapacitorSQLite } from '@capacitor-community/sqlite'

import { isAndroid } from '@/data/platform/capacitor'

import {
  DB_ENCRYPTION_VERIFIED_ON_DEVICE,
  type EncryptionPlugin,
  createDbEncryption,
  dbEncryption,
  generateEncryptionSecret,
} from './dbEncryption'

const SECRET = 'k'.repeat(32)
const OTHER = 'q'.repeat(32)

function fakePlugin(): { [K in keyof EncryptionPlugin]: ReturnType<typeof vi.fn> } & EncryptionPlugin {
  return {
    isSecretStored: vi.fn(async () => ({ result: true })),
    setEncryptionSecret: vi.fn(async () => {}),
    changeEncryptionSecret: vi.fn(async () => {}),
    isDatabaseEncrypted: vi.fn(async () => ({ result: true })),
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(isAndroid).mockReturnValue(false)
})

describe('guard flag', () => {
  it('keeps the setting hidden until verified on a device', () => {
    expect(DB_ENCRYPTION_VERIFIED_ON_DEVICE).toBe(false)
  })
})

describe('production instance on web', () => {
  it('reports unsupported everywhere and never touches the plugin', async () => {
    expect(dbEncryption.isSupported()).toBe(false)
    expect(await dbEncryption.isSecretStored()).toBe(false)
    expect(await dbEncryption.isDatabaseEncrypted('seafarer')).toBe(false)
    expect(await dbEncryption.setEncryptionSecret(SECRET)).toMatchObject({ ok: false, code: 'unsupported' })
    expect(await dbEncryption.changeEncryptionSecret(OTHER, SECRET)).toMatchObject({ ok: false, code: 'unsupported' })
    expect(CapacitorSQLite.isSecretStored).not.toHaveBeenCalled()
    expect(CapacitorSQLite.setEncryptionSecret).not.toHaveBeenCalled()
  })

  it('talks to the real plugin on Android', async () => {
    vi.mocked(isAndroid).mockReturnValue(true)
    vi.mocked(CapacitorSQLite.isSecretStored).mockResolvedValue({ result: false })
    vi.mocked(CapacitorSQLite.setEncryptionSecret).mockResolvedValue(undefined)
    expect(dbEncryption.isSupported()).toBe(true)
    expect(await dbEncryption.isSecretStored()).toBe(false)
    expect(await dbEncryption.setEncryptionSecret(SECRET)).toEqual({ ok: true })
    expect(CapacitorSQLite.setEncryptionSecret).toHaveBeenCalledWith({ passphrase: SECRET })
  })
})

describe('createDbEncryption with a supported platform', () => {
  it('reads the secret-store and encryption state', async () => {
    const plugin = fakePlugin()
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.isSecretStored()).toBe(true)
    expect(await api.isDatabaseEncrypted('seafarer')).toBe(true)
    expect(plugin.isDatabaseEncrypted).toHaveBeenCalledWith({ database: 'seafarer' })

    plugin.isSecretStored.mockResolvedValue({ result: false })
    plugin.isDatabaseEncrypted.mockResolvedValue({})
    expect(await api.isSecretStored()).toBe(false)
    expect(await api.isDatabaseEncrypted('seafarer')).toBe(false)
  })

  it('treats plugin failures in reads as false', async () => {
    const plugin = fakePlugin()
    plugin.isSecretStored.mockRejectedValue(new Error('no keystore'))
    plugin.isDatabaseEncrypted.mockRejectedValue(new Error('no file'))
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.isSecretStored()).toBe(false)
    expect(await api.isDatabaseEncrypted('seafarer')).toBe(false)
  })

  it('stores and changes the secret with the plugin option names', async () => {
    const plugin = fakePlugin()
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.setEncryptionSecret(SECRET)).toEqual({ ok: true })
    expect(plugin.setEncryptionSecret).toHaveBeenCalledWith({ passphrase: SECRET })
    expect(await api.changeEncryptionSecret(OTHER, SECRET)).toEqual({ ok: true })
    expect(plugin.changeEncryptionSecret).toHaveBeenCalledWith({ passphrase: OTHER, oldpassphrase: SECRET })
  })

  it('rejects weak secrets before calling the plugin', async () => {
    const plugin = fakePlugin()
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.setEncryptionSecret('short')).toMatchObject({ ok: false, code: 'invalid-secret' })
    expect(await api.changeEncryptionSecret('short', SECRET)).toMatchObject({ ok: false, code: 'invalid-secret' })
    expect(await api.changeEncryptionSecret(OTHER, '')).toMatchObject({ ok: false, code: 'invalid-secret' })
    expect(plugin.setEncryptionSecret).not.toHaveBeenCalled()
    expect(plugin.changeEncryptionSecret).not.toHaveBeenCalled()
  })

  it('wraps plugin errors instead of throwing', async () => {
    const plugin = fakePlugin()
    plugin.setEncryptionSecret.mockRejectedValue(new Error('secret already stored'))
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.setEncryptionSecret(SECRET)).toEqual({ ok: false, code: 'error', message: 'secret already stored' })
  })
})

describe('generateEncryptionSecret', () => {
  it('produces URL-safe base64 of at least 16 random bytes, different every time', () => {
    const a = generateEncryptionSecret()
    const b = generateEncryptionSecret()
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(a.length).toBe(43)
    expect(a).not.toBe(b)
    expect(generateEncryptionSecret(4).length).toBeGreaterThanOrEqual(22)
  })
})

describe('dbEncryption (adversarial)', () => {
  it('produces distinct, URL-safe secrets of at least the minimum length', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 50; i++) {
      const secret = generateEncryptionSecret()
      expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/)
      seen.add(secret)
    }
    expect(seen.size).toBe(50)
    expect(generateEncryptionSecret(1).length).toBeGreaterThanOrEqual(16)
  })

  it('rejects a short secret without touching the plugin', async () => {
    const plugin = fakePlugin()
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.setEncryptionSecret('')).toMatchObject({ ok: false, code: 'invalid-secret' })
    expect(await api.changeEncryptionSecret(SECRET, '')).toMatchObject({ ok: false, code: 'invalid-secret' })
    expect(plugin.setEncryptionSecret).not.toHaveBeenCalled()
    expect(plugin.changeEncryptionSecret).not.toHaveBeenCalled()
  })

  it('reports a wrong old secret as an error result, never a throw', async () => {
    const plugin = fakePlugin()
    plugin.changeEncryptionSecret.mockRejectedValue('changeEncryptionSecret: wrong passphrase')
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.changeEncryptionSecret(SECRET, OTHER)).toEqual({
      ok: false,
      code: 'error',
      message: 'changeEncryptionSecret: wrong passphrase',
    })
  })

  it('treats a non-boolean plugin result as false', async () => {
    const plugin = fakePlugin()
    plugin.isSecretStored.mockResolvedValue({ result: 'yes' })
    plugin.isDatabaseEncrypted.mockResolvedValue({})
    const api = createDbEncryption({ isSupported: () => true, plugin: () => plugin })
    expect(await api.isSecretStored()).toBe(false)
    expect(await api.isDatabaseEncrypted('seafarer')).toBe(false)
  })

  it('stays unsupported and silent when the plugin accessor itself throws', async () => {
    const api = createDbEncryption({
      isSupported: () => true,
      plugin: () => {
        throw new Error('not registered')
      },
    })
    expect(await api.isSecretStored()).toBe(false)
    expect(await api.setEncryptionSecret(SECRET)).toEqual({ ok: false, code: 'error', message: 'not registered' })
  })

  it('stays hidden until verified on a device', () => {
    expect(DB_ENCRYPTION_VERIFIED_ON_DEVICE).toBe(false)
    expect(CapacitorSQLite).toBeDefined()
  })
})
