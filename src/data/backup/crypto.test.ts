import { describe, expect, it } from 'vitest'
import { ENCRYPTED_HEADER_BYTES, decryptBytes, encryptBytes, sha256Hex } from './crypto'
import { BackupError, detectContainer } from './format'

const plain = new TextEncoder().encode('PK synthetic payload for tests')

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  expect(err).toBeInstanceOf(BackupError)
  expect((err as BackupError).code).toBe(code)
}

describe('backup crypto', () => {
  it('round-trips with the right password and uses the SEABAK1 layout', async () => {
    const enc = await encryptBytes(plain, 'correct horse')
    expect(detectContainer(enc)).toBe('encrypted')
    expect(enc.length).toBe(ENCRYPTED_HEADER_BYTES + plain.length + 16)
    expect(new TextDecoder().decode(enc.subarray(0, 7))).toBe('SEABAK1')
    expect(Array.from(await decryptBytes(enc, 'correct horse'))).toEqual(Array.from(plain))
  })

  it('uses a fresh salt and IV every time', async () => {
    const a = await encryptBytes(plain, 'pw')
    const b = await encryptBytes(plain, 'pw')
    expect(Array.from(a.subarray(7, ENCRYPTED_HEADER_BYTES))).not.toEqual(Array.from(b.subarray(7, ENCRYPTED_HEADER_BYTES)))
  })

  it('reports a wrong password as wrong-password', async () => {
    const enc = await encryptBytes(plain, 'right')
    await expectCode(decryptBytes(enc, 'wrong'), 'wrong-password')
  })

  it('detects tampered ciphertext', async () => {
    const enc = await encryptBytes(plain, 'pw')
    enc[enc.length - 1] = (enc[enc.length - 1] ?? 0) ^ 0xff
    await expectCode(decryptBytes(enc, 'pw'), 'wrong-password')
  })

  it('rejects truncated files, missing magic and empty passwords', async () => {
    const enc = await encryptBytes(plain, 'pw')
    await expectCode(decryptBytes(enc.subarray(0, ENCRYPTED_HEADER_BYTES + 3), 'pw'), 'corrupt')
    await expectCode(decryptBytes(plain, 'pw'), 'not-a-backup')
    await expectCode(encryptBytes(plain, ''), 'password-required')
    await expectCode(decryptBytes(enc, ''), 'password-required')
  })

  it('computes SHA-256 as lowercase hex', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(await sha256Hex(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  })
})
