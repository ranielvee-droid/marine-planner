import { beforeEach, describe, expect, it, vi } from 'vitest'

const { memory } = vi.hoisted(() => ({ memory: new Map<string, string>() }))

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

import {
  InvalidPinError,
  type KeyValueStore,
  PIN_PBKDF2_ITERATIONS,
  PIN_STORAGE_KEY,
  clearPin,
  constantTimeEqual,
  createPinStore,
  derivePinHash,
  fromBase64,
  hasPin,
  isValidPin,
  parsePinRecord,
  setPin,
  toBase64,
  verifyPin,
} from './pin'

function memoryStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    async get(key) {
      return map.get(key) ?? null
    },
    async set(key, value) {
      map.set(key, value)
    },
    async remove(key) {
      map.delete(key)
    },
  }
}

describe('isValidPin', () => {
  it('accepts 4 to 8 digits only', () => {
    expect(isValidPin('1234')).toBe(true)
    expect(isValidPin('12345678')).toBe(true)
    expect(isValidPin('123')).toBe(false)
    expect(isValidPin('123456789')).toBe(false)
    expect(isValidPin('12a4')).toBe(false)
    expect(isValidPin(' 1234')).toBe(false)
    expect(isValidPin('')).toBe(false)
    expect(isValidPin(1234)).toBe(false)
    expect(isValidPin(null)).toBe(false)
  })
})

describe('pin store lifecycle', () => {
  it('sets, verifies, rejects wrong PINs and clears', async () => {
    const store = memoryStore()
    const pins = createPinStore(store)
    expect(await pins.hasPin()).toBe(false)
    expect(await pins.verifyPin('2580')).toBe(false)

    await pins.setPin('2580')
    expect(await pins.hasPin()).toBe(true)
    expect(await pins.verifyPin('2580')).toBe(true)
    expect(await pins.verifyPin('2581')).toBe(false)
    expect(await pins.verifyPin('25800')).toBe(false)
    expect(await pins.verifyPin('258')).toBe(false)

    await pins.clearPin()
    expect(await pins.hasPin()).toBe(false)
    expect(await pins.verifyPin('2580')).toBe(false)
    expect(store.map.size).toBe(0)
  })

  it('stores a versioned PBKDF2 record with a 16-byte salt and 32-byte hash', async () => {
    const store = memoryStore()
    await createPinStore(store).setPin('13572468')
    const raw = store.map.get(PIN_STORAGE_KEY)
    expect(raw).toBeDefined()
    const record = parsePinRecord(raw ?? null)
    expect(record).not.toBeNull()
    expect(record?.v).toBe(1)
    expect(record?.iterations).toBe(PIN_PBKDF2_ITERATIONS)
    expect(record?.iterations).toBe(310_000)
    expect(fromBase64(record?.saltB64 ?? '')?.length).toBe(16)
    expect(fromBase64(record?.hashB64 ?? '')?.length).toBe(32)
    expect(raw).not.toContain('13572468')
  })

  it('rejects an invalid PIN without writing anything', async () => {
    const store = memoryStore()
    const pins = createPinStore(store)
    await expect(pins.setPin('123')).rejects.toBeInstanceOf(InvalidPinError)
    await expect(pins.setPin('12ab')).rejects.toMatchObject({ code: 'invalid-pin' })
    expect(store.map.size).toBe(0)
  })

  it('uses a fresh salt every time the same PIN is set', async () => {
    const store = memoryStore()
    const pins = createPinStore(store, { iterations: 1000 })
    await pins.setPin('4321')
    const first = parsePinRecord(store.map.get(PIN_STORAGE_KEY) ?? null)
    await pins.setPin('4321')
    const second = parsePinRecord(store.map.get(PIN_STORAGE_KEY) ?? null)
    expect(first?.saltB64).not.toBe(second?.saltB64)
    expect(first?.hashB64).not.toBe(second?.hashB64)
    expect(await pins.verifyPin('4321')).toBe(true)
  })

  it('fails verification for a tampered hash', async () => {
    const store = memoryStore()
    const pins = createPinStore(store, { iterations: 1000 })
    await pins.setPin('9999')
    const record = parsePinRecord(store.map.get(PIN_STORAGE_KEY) ?? null)
    const hash = fromBase64(record?.hashB64 ?? '')
    if (!record || !hash) throw new Error('record missing')
    hash[0] = (hash[0] ?? 0) ^ 0xff
    store.map.set(PIN_STORAGE_KEY, JSON.stringify({ ...record, hashB64: toBase64(hash) }))
    expect(await pins.verifyPin('9999')).toBe(false)
  })

  it('treats corrupt or foreign records as no PIN', async () => {
    const store = memoryStore()
    const pins = createPinStore(store)
    store.map.set(PIN_STORAGE_KEY, 'not json')
    expect(await pins.hasPin()).toBe(false)
    expect(await pins.verifyPin('1234')).toBe(false)
    store.map.set(PIN_STORAGE_KEY, JSON.stringify({ v: 2, saltB64: 'AA==', hashB64: 'AA==', iterations: 1 }))
    expect(await pins.hasPin()).toBe(false)
    store.map.set(PIN_STORAGE_KEY, JSON.stringify({ v: 1, saltB64: '***', hashB64: 'AA==', iterations: 1 }))
    expect(await pins.verifyPin('1234')).toBe(false)
  })

  it('verifies with the iteration count stored in the record', async () => {
    const store = memoryStore()
    await createPinStore(store, { iterations: 1000 }).setPin('7777')
    expect(await createPinStore(store).verifyPin('7777')).toBe(true)
  })
})

describe('primitives', () => {
  it('derives the same hash for the same salt and a different one for another PIN', async () => {
    const salt = new Uint8Array(16).fill(7)
    const a = await derivePinHash('1234', salt, 1000)
    const b = await derivePinHash('1234', salt, 1000)
    const c = await derivePinHash('1235', salt, 1000)
    expect(toBase64(a)).toBe(toBase64(b))
    expect(toBase64(a)).not.toBe(toBase64(c))
    expect(a.length).toBe(32)
  })

  it('compares byte arrays in constant time semantics', () => {
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true)
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false)
    expect(constantTimeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2]))).toBe(false)
    expect(constantTimeEqual(new Uint8Array(0), new Uint8Array(0))).toBe(true)
  })

  it('round-trips base64 and rejects garbage', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 255])
    expect(fromBase64(toBase64(bytes))).toEqual(bytes)
    expect(fromBase64('%%%')).toBeNull()
  })

  it('validates record shape', () => {
    expect(parsePinRecord(null)).toBeNull()
    expect(parsePinRecord('[]')).toBeNull()
    expect(parsePinRecord(JSON.stringify({ v: 1, saltB64: 'AA==', hashB64: 'AA==' }))).toBeNull()
    expect(parsePinRecord(JSON.stringify({ v: 1, saltB64: 'AA==', hashB64: 'AA==', iterations: 0 }))).toBeNull()
    expect(parsePinRecord(JSON.stringify({ v: 1, saltB64: 'AA==', hashB64: 'AA==', iterations: 1.5 }))).toBeNull()
    expect(parsePinRecord(JSON.stringify({ v: 1, saltB64: 'AA==', hashB64: 'AA==', iterations: 310000 }))).toEqual({
      v: 1,
      saltB64: 'AA==',
      hashB64: 'AA==',
      iterations: 310000,
    })
  })
})

describe('default store backed by @capacitor/preferences', () => {
  beforeEach(() => {
    memory.clear()
  })

  it('persists under sa.pin and round-trips', async () => {
    expect(await hasPin()).toBe(false)
    await setPin('1357')
    expect(memory.has('sa.pin')).toBe(true)
    expect(await hasPin()).toBe(true)
    expect(await verifyPin('1357')).toBe(true)
    expect(await verifyPin('7531')).toBe(false)
    await clearPin()
    expect(memory.has('sa.pin')).toBe(false)
    expect(await hasPin()).toBe(false)
  })
})
