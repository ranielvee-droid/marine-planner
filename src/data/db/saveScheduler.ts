/**
 * Debounced "persist the database image" helper shared by the web-side implementations:
 * CapacitorDatabase on web (`saveToStore`) and the sql.js fallback (IndexedDB image).
 * Saves are coalesced (default 300 ms), never run while a transaction is open, and are
 * flushed when the page is hidden or unloaded.
 */

export interface SaveSchedulerOptions {
  save: () => Promise<void>
  debounceMs?: number
  /** Return false while a transaction is active; the save is retried when it ends. */
  canSave?: () => boolean
  onError?: (err: unknown) => void
  /** Attach pagehide/visibilitychange listeners (default: when a window exists). */
  bindLifecycle?: boolean
}

export class SaveScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null
  private inflight: Promise<void> | null = null
  private dirty = false
  private disposed = false
  private readonly debounceMs: number
  private readonly save: () => Promise<void>
  private readonly canSave: () => boolean
  private readonly onError: (err: unknown) => void
  private readonly lifecycleBound: boolean

  private readonly onPageHide = () => {
    void this.flush()
  }
  private readonly onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') void this.flush()
  }

  constructor(options: SaveSchedulerOptions) {
    this.save = options.save
    this.debounceMs = options.debounceMs ?? 300
    this.canSave = options.canSave ?? (() => true)
    // Deliberately console, not errorReporting: the error_log write would schedule another
    // save, so a persistently failing store would report itself in a loop.
    this.onError = options.onError ?? ((err) => console.error('[SaveScheduler] save failed', err))
    const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined'
    this.lifecycleBound = options.bindLifecycle ?? hasWindow
    if (this.lifecycleBound && hasWindow) {
      window.addEventListener('pagehide', this.onPageHide)
      document.addEventListener('visibilitychange', this.onVisibilityChange)
    }
  }

  /** True while a save is scheduled or running. */
  get pending(): boolean {
    return this.dirty || this.inflight !== null
  }

  /** Marks the image dirty and (re)starts the debounce timer. */
  schedule(): void {
    if (this.disposed) return
    this.dirty = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      void this.flush()
    }, this.debounceMs)
  }

  /** Saves now if dirty (and allowed); resolves when no save is outstanding. */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    while (this.dirty) {
      if (this.inflight) {
        await this.inflight
        continue
      }
      if (!this.canSave()) return // the transaction end schedules again
      this.dirty = false
      this.inflight = this.runSave()
      await this.inflight
    }
    if (this.inflight) await this.inflight
  }

  private async runSave(): Promise<void> {
    try {
      await this.save()
    } catch (err) {
      this.onError(err)
    } finally {
      this.inflight = null
    }
  }

  dispose(): void {
    this.disposed = true
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.lifecycleBound && typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.removeEventListener('pagehide', this.onPageHide)
      document.removeEventListener('visibilitychange', this.onVisibilityChange)
    }
  }
}
