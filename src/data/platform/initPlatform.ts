/**
 * Boot step 2a (docs/architecture.md §3): prepare the SQLite plugin before `openDatabase()`.
 *
 * - Android: nothing to do; the native plugin is ready.
 * - Web: define the `jeep-sqlite` custom element, add one `<jeep-sqlite>` to the body, wait
 *   for it, then `CapacitorSQLite.initWebStore()`. The wasm is served from `/assets/`
 *   (`public/assets/sql-wasm.wasm`, jeep-sqlite's default `wasmPath`), so nothing is fetched
 *   from the network.
 *
 * If the web store cannot be started (old WebView, blocked IndexedDB, timeout), the result
 * says `backend: 'sqljs'` and the shell passes that to `openDatabase({ backend })`, which then
 * uses the sql.js fallback instead of a half-initialised jeep-sqlite. Never throws.
 */
import { Capacitor } from '@capacitor/core'
import { reportError } from '@/data/platform/errorReporting'

export const JEEP_SQLITE_TAG = 'jeep-sqlite'
const DEFAULT_TIMEOUT_MS = 10_000

export type DatabaseBackend = 'auto' | 'sqljs'

export interface InitPlatformResult {
  platform: 'native' | 'web'
  /** What `openDatabase({ backend })` should use. */
  backend: DatabaseBackend
}

export interface InitPlatformDeps {
  isNative?: () => boolean
  /** Registers the custom element (default: `jeep-sqlite/loader`, loaded on demand). */
  defineElements?: () => Promise<void>
  /** Default: `CapacitorSQLite.initWebStore()`. */
  initWebStore?: () => Promise<void>
  doc?: Document
  timeoutMs?: number
}

async function defaultDefineElements(): Promise<void> {
  const { defineCustomElements } = await import('jeep-sqlite/loader')
  defineCustomElements(window)
}

async function defaultInitWebStore(): Promise<void> {
  const { CapacitorSQLite } = await import('@capacitor-community/sqlite')
  await CapacitorSQLite.initWebStore()
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

let pending: Promise<InitPlatformResult> | null = null

/** Idempotent: concurrent and repeated calls share one initialisation. */
export function initPlatform(deps: InitPlatformDeps = {}): Promise<InitPlatformResult> {
  pending ??= runInit(deps)
  return pending
}

async function runInit(deps: InitPlatformDeps): Promise<InitPlatformResult> {
  const isNative = deps.isNative ?? (() => Capacitor.isNativePlatform())
  if (isNative()) return { platform: 'native', backend: 'auto' }

  const doc = deps.doc ?? (typeof document === 'undefined' ? undefined : document)
  if (!doc || typeof customElements === 'undefined') return { platform: 'web', backend: 'sqljs' }
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS
  try {
    await (deps.defineElements ?? defaultDefineElements)()
    if (!doc.querySelector(JEEP_SQLITE_TAG)) {
      const el = doc.createElement(JEEP_SQLITE_TAG)
      // The CapacitorDatabase wrapper saves to the store itself (debounced, flushed on pagehide).
      el.setAttribute('autoSave', 'false')
      doc.body.appendChild(el)
    }
    await withTimeout(customElements.whenDefined(JEEP_SQLITE_TAG), timeoutMs, 'jeep-sqlite definition')
    await withTimeout((deps.initWebStore ?? defaultInitWebStore)(), timeoutMs, 'initWebStore')
    return { platform: 'web', backend: 'auto' }
  } catch (err) {
    reportError(err, { source: 'platform.init', step: 'jeep-sqlite' })
    return { platform: 'web', backend: 'sqljs' }
  }
}

/** Test helper: forget the shared initialisation. */
export function resetInitPlatform(): void {
  pending = null
}
