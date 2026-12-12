import { afterEach, describe, expect, it, vi } from 'vitest'
import { JEEP_SQLITE_TAG, initPlatform, resetInitPlatform } from './initPlatform'
import { queuedReportCount, resetErrorReporting } from './errorReporting'

let defined = false

/** Registers a stand-in element once per test file (custom elements cannot be undefined). */
async function defineFake(): Promise<void> {
  if (defined || customElements.get(JEEP_SQLITE_TAG)) return
  customElements.define(JEEP_SQLITE_TAG, class extends HTMLElement {})
  defined = true
}

afterEach(() => {
  resetInitPlatform()
  resetErrorReporting()
  document.body.innerHTML = ''
})

describe('initPlatform', () => {
  it('does nothing on native', async () => {
    const defineElements = vi.fn(defineFake)
    const result = await initPlatform({ isNative: () => true, defineElements })
    expect(result).toEqual({ platform: 'native', backend: 'auto' })
    expect(defineElements).not.toHaveBeenCalled()
  })

  it('defines the element, appends one <jeep-sqlite> and starts the web store', async () => {
    const initWebStore = vi.fn(async () => undefined)
    const result = await initPlatform({ isNative: () => false, defineElements: defineFake, initWebStore })
    expect(result).toEqual({ platform: 'web', backend: 'auto' })
    expect(document.querySelectorAll(JEEP_SQLITE_TAG)).toHaveLength(1)
    expect(document.querySelector(JEEP_SQLITE_TAG)?.getAttribute('autoSave')).toBe('false')
    expect(initWebStore).toHaveBeenCalledTimes(1)
  })

  it('shares one initialisation between concurrent callers', async () => {
    const initWebStore = vi.fn(async () => undefined)
    const deps = { isNative: () => false, defineElements: defineFake, initWebStore }
    const [a, b] = await Promise.all([initPlatform(deps), initPlatform(deps)])
    expect(a).toBe(b)
    expect(initWebStore).toHaveBeenCalledTimes(1)
  })

  it('does not add a second element when one is already in the document', async () => {
    document.body.appendChild(document.createElement(JEEP_SQLITE_TAG))
    await initPlatform({ isNative: () => false, defineElements: defineFake, initWebStore: async () => undefined })
    expect(document.querySelectorAll(JEEP_SQLITE_TAG)).toHaveLength(1)
  })

  it('falls back to sql.js and reports when the web store fails', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await initPlatform({
      isNative: () => false,
      defineElements: defineFake,
      initWebStore: async () => {
        throw new Error('IndexedDB blocked')
      },
    })
    expect(result).toEqual({ platform: 'web', backend: 'sqljs' })
    expect(queuedReportCount()).toBe(1)
    expect(spy).toHaveBeenCalled()
  })

  it('falls back to sql.js when the web store never answers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await initPlatform({
      isNative: () => false,
      defineElements: defineFake,
      initWebStore: () => new Promise<void>(() => undefined),
      timeoutMs: 20,
    })
    expect(result.backend).toBe('sqljs')
  })

  it('falls back to sql.js when the element cannot be defined', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const result = await initPlatform({
      isNative: () => false,
      defineElements: async () => {
        throw new Error('loader failed')
      },
      initWebStore: async () => undefined,
    })
    expect(result.backend).toBe('sqljs')
  })
})
