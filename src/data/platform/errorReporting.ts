/**
 * Local error reporting (docs/architecture.md §10). Entries go to the `error_log` table
 * (newest 500 kept) and to the console. Nothing is ever sent anywhere.
 *
 * Reports made before a database is available are queued (newest 100) and written once
 * `setErrorSink(db)` is called from the boot sequence.
 */
import type { Database } from '@/data/db/Database'
import { addErrorLog, type ErrorLogInput } from '@/data/repositories/errorLog'
import { nowIso } from '@/domain/ids'
import { safeJsonStringify } from '@/domain/json'
import type { ErrorLevel } from '@/domain/types'

export interface ReportContext {
  /** Where the error came from, e.g. `backup.export`, `window.onerror`. */
  source?: string
  level?: ErrorLevel
  [key: string]: unknown
}

export interface NormalizedError {
  name: string
  message: string
  stack: string | null
}

const MAX_QUEUE = 100
/** Identical consecutive reports inside this window are not written again (render loops). */
const BURST_WINDOW_MS = 1000

let sink: Database | null = null
const queue: ErrorLogInput[] = []
let pending: Promise<void> = Promise.resolve()
let lastKey = ''
let lastAt = 0
let uninstall: (() => void) | null = null

/** Context keys whose values are never stored or printed (PINs, passwords, keys, secrets). */
const SENSITIVE_KEY = /(pass(word|phrase|code)|secret|token|credential|private|^pin(?:[A-Z_]|$)|^iv$|^salt$|keyMaterial|keyBytes|apiKey|encryptionKey)/i
export const REDACTED = '[redacted]'

/** Replaces the values of secret-looking keys, at any depth (arrays and objects). */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((v) => redactSensitive(v, depth + 1))
  if (value instanceof Error || value instanceof Date || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? REDACTED : redactSensitive(v, depth + 1)
  }
  return out
}

export function normalizeError(err: unknown): NormalizedError {
  if (err instanceof Error) {
    return { name: err.name || 'Error', message: err.message || err.name || 'Error', stack: err.stack ?? null }
  }
  if (typeof err === 'string') return { name: 'Error', message: err, stack: null }
  if (err !== null && typeof err === 'object') {
    const o = err as Record<string, unknown>
    const message = typeof o.message === 'string' && o.message ? o.message : safeJsonStringify(redactSensitive(err), { maxLength: 500 })
    return {
      name: typeof o.name === 'string' && o.name ? o.name : 'Error',
      message,
      stack: typeof o.stack === 'string' ? o.stack : null,
    }
  }
  return { name: 'Error', message: String(err), stack: null }
}

/** Connects (or disconnects, with `null`) the database that receives reports; flushes the queue. */
export function setErrorSink(db: Database | null): void {
  sink = db
  if (db) for (const entry of queue.splice(0)) enqueueWrite(entry)
}

/** Resolves once every report issued so far has been written (or dropped). For tests and shutdown. */
export function flushErrorReports(): Promise<void> {
  return pending
}

function enqueueWrite(entry: ErrorLogInput): void {
  const db = sink
  if (!db) {
    if (queue.length >= MAX_QUEUE) queue.shift()
    queue.push(entry)
    return
  }
  pending = pending
    .then(() => addErrorLog(db, entry))
    .then(
      () => undefined,
      (writeErr: unknown) => {
        // Never report a reporting failure: that would loop.
        console.error('[errorReporting] could not write to error_log', writeErr)
      },
    )
}

export function report(level: ErrorLevel, err: unknown, context: ReportContext = {}): void {
  try {
    const { source, level: _level, ...rawExtra } = context
    const extra = redactSensitive(rawExtra) as Record<string, unknown>
    const normalized = normalizeError(err)
    const consoleFn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info
    consoleFn(`[${level}] ${source ?? 'app'}: ${normalized.message}`)

    const key = `${level}|${source ?? ''}|${normalized.message}|${safeJsonStringify(extra, { maxLength: 500 })}`
    const now = Date.now()
    if (key === lastKey && now - lastAt < BURST_WINDOW_MS) {
      lastAt = now
      return
    }
    lastKey = key
    lastAt = now

    enqueueWrite({
      at: nowIso(),
      level,
      source: source ?? null,
      message: normalized.message,
      stack: normalized.stack,
      context: { name: normalized.name, ...extra },
    })
  } catch (reportingErr) {
    console.error('[errorReporting] failed to report', reportingErr)
  }
}

export function reportError(err: unknown, context?: ReportContext): void {
  report(context?.level ?? 'error', err, context)
}

export function reportWarning(err: unknown, context?: ReportContext): void {
  report('warn', err, context)
}

export function reportInfo(message: string, context?: ReportContext): void {
  report('info', message, context)
}

type ErrorEventTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>

/**
 * Listens for uncaught errors and unhandled promise rejections. Idempotent; returns a function
 * that removes the listeners. The React ErrorBoundary calls `reportError` directly.
 */
export function installGlobalErrorHandlers(target?: ErrorEventTarget): () => void {
  if (uninstall) return uninstall
  const win: ErrorEventTarget | undefined = target ?? (typeof window !== 'undefined' ? window : undefined)
  if (!win) return () => {}

  const onError = (event: Event) => {
    const e = event as Partial<ErrorEvent>
    reportError(e.error ?? e.message ?? 'Unknown error', {
      source: 'window.onerror',
      file: e.filename,
      line: e.lineno,
      column: e.colno,
    })
  }
  const onRejection = (event: Event) => {
    const e = event as Partial<PromiseRejectionEvent>
    reportError(e.reason ?? 'Unhandled promise rejection', { source: 'unhandledrejection' })
  }
  win.addEventListener('error', onError)
  win.addEventListener('unhandledrejection', onRejection)
  uninstall = () => {
    win.removeEventListener('error', onError)
    win.removeEventListener('unhandledrejection', onRejection)
    uninstall = null
  }
  return uninstall
}

/** Clears module state between tests. */
export function resetErrorReporting(): void {
  if (uninstall) uninstall()
  sink = null
  queue.length = 0
  pending = Promise.resolve()
  lastKey = ''
  lastAt = 0
}

/** Number of reports waiting for a sink (for tests). */
export function queuedReportCount(): number {
  return queue.length
}
