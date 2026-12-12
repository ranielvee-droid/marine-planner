import { Preferences } from '@capacitor/preferences'

/** Preferences key. The PIN hash never goes into the database or into backups. */
export const PIN_STORAGE_KEY = 'sa.pin'
export const PIN_MIN_LENGTH = 4
export const PIN_MAX_LENGTH = 8
export const PIN_PBKDF2_ITERATIONS = 310_000
/**
 * Upper bound accepted from a stored record. A tampered or corrupted record with an
 * absurd count (say 10^12) would otherwise keep the lock screen deriving for hours.
 */
export const PIN_MAX_ITERATIONS = 5_000_000

const PIN_SALT_BYTES = 16
const PIN_HASH_BITS = 256
const PIN_PATTERN = /^[0-9]{4,8}$/

type Bytes = Uint8Array<ArrayBuffer>

/** Stored shape (JSON). `v` allows a future migration of the hashing scheme. */
export interface PinRecord {
  v: 1
  saltB64: string
  hashB64: string
  iterations: number
}

/** Minimal key-value storage so the PIN logic can run against any backend (tests inject memory). */
export interface KeyValueStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** Default backend: @capacitor/preferences (SharedPreferences on Android, localStorage on web). */
export const preferencesStore: KeyValueStore = {
  async get(key) {
    return (await Preferences.get({ key })).value
  },
  async set(key, value) {
    await Preferences.set({ key, value })
  },
  async remove(key) {
    await Preferences.remove({ key })
  },
}

export class InvalidPinError extends Error {
  readonly code = 'invalid-pin' as const
  constructor() {
    super(`PIN must be ${PIN_MIN_LENGTH} to ${PIN_MAX_LENGTH} digits`)
    this.name = 'InvalidPinError'
  }
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_PATTERN.test(pin)
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function fromBase64(text: string): Bytes | null {
  try {
    const binary = atob(text)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

/** PBKDF2-SHA-256 of the PIN. Exported for tests and for future record migrations. */
export async function derivePinHash(pin: string, salt: Bytes, iterations: number): Promise<Bytes> {
  const material = new TextEncoder().encode(pin)
  const key = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, PIN_HASH_BITS)
  return new Uint8Array(bits)
}

/** Compares two byte arrays without early exit, so timing does not leak the matching prefix. */
export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const length = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

export function parsePinRecord(raw: string | null): PinRecord | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const record = value as Record<string, unknown>
    if (record.v !== 1) return null
    if (typeof record.saltB64 !== 'string' || typeof record.hashB64 !== 'string') return null
    if (
      typeof record.iterations !== 'number' ||
      !Number.isInteger(record.iterations) ||
      record.iterations < 1 ||
      record.iterations > PIN_MAX_ITERATIONS
    ) {
      return null
    }
    return { v: 1, saltB64: record.saltB64, hashB64: record.hashB64, iterations: record.iterations }
  } catch {
    return null
  }
}

export interface PinStore {
  hasPin(): Promise<boolean>
  /** Hashes and stores the PIN. Rejects with InvalidPinError when it is not 4-8 digits. */
  setPin(pin: string): Promise<void>
  /** True only for the exact PIN; false for wrong, malformed, or when no PIN is set. */
  verifyPin(pin: string): Promise<boolean>
  clearPin(): Promise<void>
}

export interface PinStoreOptions {
  /** Override only in tests; production uses PIN_PBKDF2_ITERATIONS. */
  iterations?: number
}

export function createPinStore(store: KeyValueStore = preferencesStore, options: PinStoreOptions = {}): PinStore {
  const iterations = options.iterations ?? PIN_PBKDF2_ITERATIONS

  return {
    async hasPin() {
      return parsePinRecord(await store.get(PIN_STORAGE_KEY)) !== null
    },

    async setPin(pin) {
      if (!isValidPin(pin)) throw new InvalidPinError()
      const salt = crypto.getRandomValues(new Uint8Array(PIN_SALT_BYTES))
      const hash = await derivePinHash(pin, salt, iterations)
      const record: PinRecord = { v: 1, saltB64: toBase64(salt), hashB64: toBase64(hash), iterations }
      await store.set(PIN_STORAGE_KEY, JSON.stringify(record))
    },

    async verifyPin(pin) {
      if (!isValidPin(pin)) return false
      const record = parsePinRecord(await store.get(PIN_STORAGE_KEY))
      if (!record) return false
      const salt = fromBase64(record.saltB64)
      const expected = fromBase64(record.hashB64)
      if (!salt || !expected) return false
      const actual = await derivePinHash(pin, salt, record.iterations)
      return constantTimeEqual(actual, expected)
    },

    async clearPin() {
      await store.remove(PIN_STORAGE_KEY)
    },
  }
}

const defaultPinStore = createPinStore()

export const hasPin = (): Promise<boolean> => defaultPinStore.hasPin()
export const setPin = (pin: string): Promise<void> => defaultPinStore.setPin(pin)
export const verifyPin = (pin: string): Promise<boolean> => defaultPinStore.verifyPin(pin)
export const clearPin = (): Promise<void> => defaultPinStore.clearPin()
