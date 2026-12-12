import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { memory } = vi.hoisted(() => ({ memory: new Map<string, string>() }))

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: vi.fn(() => 'web'),
    isNativePlatform: vi.fn(() => false),
  },
}))
vi.mock('@capacitor/app', () => ({ App: { getInfo: vi.fn() } }))
vi.mock('@capacitor/device', () => ({ Device: { getId: vi.fn(), getInfo: vi.fn() } }))
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: memory.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      memory.set(key, value)
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      memory.delete(key)
    }),
  },
}))

import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Device } from '@capacitor/device'
import { Preferences } from '@capacitor/preferences'

import { DEVICE_ID_KEY, appVersion, deviceInfo, isAndroid, isNative, platform } from './capacitor'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const webDevice = {
  model: 'linux',
  platform: 'web' as const,
  operatingSystem: 'unknown' as const,
  osVersion: 'linux',
  manufacturer: 'Browser Vendor',
  isVirtual: false,
  webViewVersion: '130',
}

function setPlatform(name: 'web' | 'android') {
  vi.mocked(Capacitor.getPlatform).mockReturnValue(name)
  vi.mocked(Capacitor.isNativePlatform).mockReturnValue(name !== 'web')
}

beforeEach(() => {
  memory.clear()
  vi.clearAllMocks()
  setPlatform('web')
  vi.mocked(Device.getInfo).mockResolvedValue(webDevice)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('platform detection', () => {
  it('reports web when Capacitor runs in a browser', () => {
    expect(platform()).toBe('web')
    expect(isNative()).toBe(false)
    expect(isAndroid()).toBe(false)
  })

  it('reports android when running inside the native shell', () => {
    setPlatform('android')
    expect(platform()).toBe('android')
    expect(isNative()).toBe(true)
    expect(isAndroid()).toBe(true)
  })

  it('treats unknown platform names as web', () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue('electron')
    expect(platform()).toBe('web')
  })
})

describe('appVersion', () => {
  it('reads Vite env values on web', async () => {
    vi.stubEnv('VITE_APP_VERSION', '1.2.3')
    vi.stubEnv('VITE_APP_BUILD', '42')
    const info = await appVersion()
    expect(info).toMatchObject({ version: '1.2.3', build: '42', id: 'web' })
    expect(App.getInfo).not.toHaveBeenCalled()
  })

  it('falls back to 0.0.0 on web when no version is defined', async () => {
    vi.stubEnv('VITE_APP_VERSION', '')
    const info = await appVersion()
    expect(info.version).toBe('0.0.0')
    expect(info.build.length).toBeGreaterThan(0)
  })

  it('uses App.getInfo on native', async () => {
    setPlatform('android')
    vi.mocked(App.getInfo).mockResolvedValue({ name: 'Seafarer Assistant', id: 'com.example.app', build: '7', version: '0.1.0' })
    expect(await appVersion()).toEqual({ name: 'Seafarer Assistant', id: 'com.example.app', build: '7', version: '0.1.0' })
  })

  it('never throws when the native call fails', async () => {
    setPlatform('android')
    vi.mocked(App.getInfo).mockRejectedValue(new Error('plugin missing'))
    const info = await appVersion()
    expect(info.id).toBe('web')
  })
})

describe('deviceInfo', () => {
  it('generates and persists a UUID device id on web', async () => {
    const first = await deviceInfo()
    expect(first.deviceId).toMatch(UUID_PATTERN)
    expect(first.platform).toBe('web')
    expect(memory.get(DEVICE_ID_KEY)).toBe(first.deviceId)
    expect(Preferences.set).toHaveBeenCalledWith({ key: DEVICE_ID_KEY, value: first.deviceId })

    const second = await deviceInfo()
    expect(second.deviceId).toBe(first.deviceId)
    expect(Preferences.set).toHaveBeenCalledTimes(1)
  })

  it('reuses a previously stored web id', async () => {
    memory.set(DEVICE_ID_KEY, 'stored-id')
    expect((await deviceInfo()).deviceId).toBe('stored-id')
    expect(Device.getId).not.toHaveBeenCalled()
  })

  it('copies model, manufacturer and OS version from the Device plugin', async () => {
    const info = await deviceInfo()
    expect(info).toMatchObject({ model: 'linux', manufacturer: 'Browser Vendor', osVersion: 'linux', isVirtual: false })
    expect(info.name).toBeUndefined()
  })

  it('uses the OS identifier on native', async () => {
    setPlatform('android')
    vi.mocked(Device.getId).mockResolvedValue({ identifier: 'abcdef0123456789' })
    vi.mocked(Device.getInfo).mockResolvedValue({ ...webDevice, platform: 'android', operatingSystem: 'android', name: 'Bridge tablet' })
    const info = await deviceInfo()
    expect(info.deviceId).toBe('abcdef0123456789')
    expect(info.platform).toBe('android')
    expect(info.name).toBe('Bridge tablet')
    expect(Preferences.set).not.toHaveBeenCalled()
  })

  it('falls back to a persisted id when the native id is unavailable', async () => {
    setPlatform('android')
    vi.mocked(Device.getId).mockRejectedValue(new Error('no id'))
    const info = await deviceInfo()
    expect(info.deviceId).toMatch(UUID_PATTERN)
    expect(memory.get(DEVICE_ID_KEY)).toBe(info.deviceId)
  })

  it('reports unknowns instead of throwing when Device.getInfo fails', async () => {
    vi.mocked(Device.getInfo).mockRejectedValue(new Error('boom'))
    const info = await deviceInfo()
    expect(info.model).toBe('unknown')
    expect(info.manufacturer).toBe('unknown')
    expect(info.osVersion).toBe('unknown')
    expect(info.deviceId).toMatch(UUID_PATTERN)
  })
})

describe('deviceInfo (adversarial)', () => {
  it('concurrent first-launch calls agree on one persisted id', async () => {
    const [a, b, c] = await Promise.all([deviceInfo(), deviceInfo(), deviceInfo()])
    expect(a.deviceId).toBe(b.deviceId)
    expect(b.deviceId).toBe(c.deviceId)
    expect(memory.get(DEVICE_ID_KEY)).toBe(a.deviceId)
    expect(Preferences.set).toHaveBeenCalledTimes(1)
  })

  it('an empty stored id is replaced by a fresh UUID', async () => {
    memory.set(DEVICE_ID_KEY, '')
    const info = await deviceInfo()
    expect(info.deviceId).toMatch(UUID_PATTERN)
  })

  it('still returns an id when Preferences is unavailable', async () => {
    vi.mocked(Preferences.get).mockRejectedValueOnce(new Error('no storage'))
    vi.mocked(Preferences.set).mockRejectedValueOnce(new Error('no storage'))
    expect((await deviceInfo()).deviceId).toMatch(UUID_PATTERN)
  })

  it('treats a native platform with an unknown name as web for platform() but native for isNative()', () => {
    vi.mocked(Capacitor.getPlatform).mockReturnValue('electron')
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true)
    expect(platform()).toBe('web')
    expect(isAndroid()).toBe(false)
    expect(isNative()).toBe(true)
  })
})
