import { describe, expect, it } from 'vitest'

// Guards the test environment the rest of the suite relies on (jsdom + polyfills from setup.ts).
describe('test environment', () => {
  it('provides WebCrypto SubtleCrypto for PIN hashing and backup encryption', async () => {
    expect(globalThis.crypto?.subtle).toBeDefined()
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'))
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
    expect(hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('provides IndexedDB (fake-indexeddb) for the web backup store', () => {
    expect(globalThis.indexedDB).toBeDefined()
  })

  it('provides matchMedia for window-class and theme queries', () => {
    expect(window.matchMedia('(min-width: 600px)')).toHaveProperty('matches')
  })
})
