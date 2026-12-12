import { describe, expect, it, vi } from 'vitest'
import { Directory } from '@capacitor/filesystem'
import { ensureDir, fromBase64, readFileBytes, toBase64, toBytes } from './files'

describe('base64 helpers', () => {
  it('round-trips every byte value', () => {
    const all = Uint8Array.from({ length: 256 }, (_, i) => i)
    expect(Array.from(fromBase64(toBase64(all)))).toEqual(Array.from(all))
  })

  it('handles inputs larger than one chunk', () => {
    const big = Uint8Array.from({ length: 100_003 }, (_, i) => (i * 31) % 256)
    const back = fromBase64(toBase64(big))
    expect(back.length).toBe(big.length)
    expect(back[99_999]).toBe(big[99_999])
  })

  it('accepts URL-safe, unpadded and data-URL input; rejects garbage', () => {
    expect(Array.from(fromBase64('AP-A'))).toEqual([0, 255, 128])
    expect(Array.from(fromBase64('AP_A'))).toEqual([0, 255, 192])
    expect(Array.from(fromBase64('AQI'))).toEqual([1, 2])
    expect(Array.from(fromBase64('data:application/octet-stream;base64,AQI='))).toEqual([1, 2])
    expect(toBase64(new Uint8Array())).toBe('')
    expect(() => fromBase64('A')).toThrow(RangeError)
    expect(() => fromBase64('@@@@')).toThrow(RangeError)
  })

  it('toBytes copies views into an exact buffer', () => {
    const backing = new Uint8Array([9, 1, 2, 9])
    const view = backing.subarray(1, 3)
    const copy = toBytes(view)
    expect(copy.buffer.byteLength).toBe(2)
    expect(Array.from(copy)).toEqual([1, 2])
  })
})

describe('readFileBytes', () => {
  it('reads inline base64 data and Blobs from picked files', async () => {
    expect(Array.from(await readFileBytes({ data: 'AQID' }))).toEqual([1, 2, 3])
    expect(Array.from(await readFileBytes({ blob: new Blob([new Uint8Array([4, 5])]) }))).toEqual([4, 5])
    await expect(readFileBytes({ name: 'empty' })).rejects.toThrow(/no data/)
  })
})

describe('ensureDir', () => {
  it('creates recursively and tolerates an existing folder', async () => {
    const mkdir = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Directory exists'))
    await ensureDir('A/B', Directory.Documents, { mkdir })
    await ensureDir('A/B', Directory.Documents, { mkdir })
    expect(mkdir).toHaveBeenCalledWith({ path: 'A/B', directory: Directory.Documents, recursive: true })
    mkdir.mockRejectedValueOnce(new Error('Permission denied'))
    await expect(ensureDir('A/B', Directory.Documents, { mkdir })).rejects.toThrow('Permission denied')
  })
})
