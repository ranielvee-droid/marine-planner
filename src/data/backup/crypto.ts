/**
 * Backup encryption (docs/architecture.md §8): AES-256-GCM with a key from
 * PBKDF2-SHA-256(password, 16-byte salt, 600 000 iterations) and a 12-byte IV.
 * Layout: `"SEABAK1" | salt(16) | iv(12) | ciphertext+tag`. WebCrypto only.
 */
import { type Bytes, toBytes } from '@/data/platform/files'
import { BackupError, ENCRYPTED_MAGIC } from './format'

export const PBKDF2_ITERATIONS = 600_000
export const SALT_BYTES = 16
export const IV_BYTES = 12
const TAG_BYTES = 16
const MAGIC = new TextEncoder().encode(ENCRYPTED_MAGIC)
export const ENCRYPTED_HEADER_BYTES = MAGIC.length + SALT_BYTES + IV_BYTES

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle
  if (!s) throw new BackupError('storage', 'WebCrypto (crypto.subtle) is not available')
  return s
}

function randomBytes(n: number): Bytes {
  return globalThis.crypto.getRandomValues(new Uint8Array(n))
}

async function deriveKey(password: string, salt: Bytes, iterations: number): Promise<CryptoKey> {
  // NFC: the same password typed on two keyboards (composed vs decomposed accents) gives one key.
  const encoded = toBytes(new TextEncoder().encode(password.normalize('NFC')))
  const material = await subtle().importKey('raw', encoded, 'PBKDF2', false, ['deriveKey'])
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function requirePassword(password: string): void {
  if (typeof password !== 'string' || password.length === 0) {
    throw new BackupError('password-required', 'A non-empty password is required')
  }
}

export interface CryptoOptions {
  /** Tests only: lowers the PBKDF2 cost. Files written with another count cannot be read by the app. */
  iterations?: number
}

export async function encryptBytes(plain: Uint8Array, password: string, options: CryptoOptions = {}): Promise<Bytes> {
  requirePassword(password)
  const salt = randomBytes(SALT_BYTES)
  const iv = randomBytes(IV_BYTES)
  const key = await deriveKey(password, salt, options.iterations ?? PBKDF2_ITERATIONS)
  const cipher = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, toBytes(plain)))
  const out = new Uint8Array(ENCRYPTED_HEADER_BYTES + cipher.length)
  out.set(MAGIC, 0)
  out.set(salt, MAGIC.length)
  out.set(iv, MAGIC.length + SALT_BYTES)
  out.set(cipher, ENCRYPTED_HEADER_BYTES)
  return out
}

/** Throws BackupError: 'not-a-backup' (no magic), 'corrupt' (truncated), 'wrong-password' (tag check failed). */
export async function decryptBytes(bytes: Uint8Array, password: string, options: CryptoOptions = {}): Promise<Bytes> {
  requirePassword(password)
  if (bytes.length < MAGIC.length || !MAGIC.every((b, i) => bytes[i] === b)) {
    throw new BackupError('not-a-backup', 'Not an encrypted backup')
  }
  if (bytes.length < ENCRYPTED_HEADER_BYTES + TAG_BYTES) throw new BackupError('corrupt', 'Encrypted backup is truncated')
  const salt = toBytes(bytes.subarray(MAGIC.length, MAGIC.length + SALT_BYTES))
  const iv = toBytes(bytes.subarray(MAGIC.length + SALT_BYTES, ENCRYPTED_HEADER_BYTES))
  const cipher = toBytes(bytes.subarray(ENCRYPTED_HEADER_BYTES))
  const key = await deriveKey(password, salt, options.iterations ?? PBKDF2_ITERATIONS)
  try {
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv }, key, cipher))
  } catch (err) {
    // GCM cannot tell a wrong password from tampered ciphertext; both fail authentication.
    throw new BackupError('wrong-password', 'Wrong password, or the encrypted file was altered', {}, err)
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await subtle().digest('SHA-256', toBytes(bytes)))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}
