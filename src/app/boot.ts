/**
 * Boot sequence (docs/architecture.md §3). `boot()` runs once behind `<BootGate/>`:
 *
 *   a. initPlatform()            jeep-sqlite + initWebStore on web; never throws
 *   b. openDatabase({ backend }) migrate inside; on web a failing jeep-sqlite open retries with sql.js
 *      setErrorSink(db) + installGlobalErrorHandlers()
 *   (dev seed: only when the URL carries ?seed=demo; see seed.ts)
 *   c. settings -> initI18n(language) -> theme (setting wins over the localStorage mirror, except `auto`)
 *   d. security: read the persisted PIN attempt guard (failures + cool-down survive a restart), then
 *      lock the scopes the settings protect when a PIN exists
 *   e. start route: no person -> /onboarding
 *   f. background services: app-state listener (auto-lock + scheduler re-run) at once; the backup
 *      scheduler (and with it the whole backup module: zip, crypto, restore) is loaded with a
 *      dynamic import() after the first paint, so it never weighs on the entry chunk.
 *      A tapped expiry notification opens its certificate (through the navigation bridge; the
 *      Me lock still applies on that route). Theme persistence lives in SettingsProvider.
 *
 * Every dependency is injectable so the sequence and its decisions are unit-testable.
 */
import { App } from '@capacitor/app'
import type { PluginListenerHandle } from '@capacitor/core'

import type { Database } from '@/data/db/Database'
import { isNative } from '@/data/platform/capacitor'
import { type InitPlatformResult, type DatabaseBackend } from '@/data/platform/initPlatform'
import { installGlobalErrorHandlers, reportError, reportWarning, setErrorSink } from '@/data/platform/errorReporting'
import { getAllSettings, getFirstPerson } from '@/data/repositories'
import {
  type AutoLockSecuritySettings,
  type LockScope,
  computeScopesToLock,
  hasPin,
  lockStore,
  shouldLockAfterBackground,
} from '@/data/security'
import { nowIso } from '@/domain/ids'
import type { Settings } from '@/domain/settings'
import { type ThemePreference, isThemePreference, readInitialTheme, useThemeStore } from '@/design/theme'
import { toast } from '@/design/components/toastStore'
import { hydrateLockGuard } from '@/features/lock/guard'
import { i18n, initI18n } from '@/i18n'

import { requestNavigation } from './providers/navigationBridge'
import { type Repos, repos } from './repos'
import { useShellStore } from './shellStore'

export type StartRoute = '/' | '/onboarding'

export type BootIssueCode = 'storage-fallback' | 'i18n' | 'security' | 'seed' | 'services'

/** A non-fatal problem met during boot. The app still starts; the shell may show a notice. */
export interface BootIssue {
  code: BootIssueCode
  error?: unknown
}

export interface BootResult {
  db: Database
  repos: Repos
  settings: Settings
  startRoute: StartRoute
  bootErrors: BootIssue[]
  backend: DatabaseBackend
  platform: InitPlatformResult['platform']
  /** Stops the background services (tests; a restore that reloads does not need it). */
  stop: () => void
}

// ---------------------------------------------------------------------------------------------
// Decisions (pure, unit-tested)
// ---------------------------------------------------------------------------------------------

/** No person row yet -> onboarding; else Home. */
export function decideStartRoute(hasPerson: boolean): StartRoute {
  return hasPerson ? '/' : '/onboarding'
}

/** Scopes to lock at boot: none without a PIN (nothing could unlock them), else what the settings protect. */
export function scopesToLockAtBoot(pinExists: boolean, security: AutoLockSecuritySettings): LockScope[] {
  return pinExists ? computeScopesToLock(security) : []
}

/**
 * The stored setting wins over the localStorage mirror (architecture §3c), except when the setting
 * is still `auto` and the mirror holds an explicit theme: then the mirror was set before the
 * setting existed (first run, screenshot runs) and is adopted, so the first frame never changes.
 */
export function resolveBootTheme(setting: ThemePreference, mirror: ThemePreference): ThemePreference {
  if (setting !== 'auto') return setting
  return isThemePreference(mirror) ? mirror : 'auto'
}

/** On the web, a jeep-sqlite open that fails is retried once with the sql.js fallback. */
export function shouldRetryWithSqlJs(platform: InitPlatformResult['platform'], backendTried: DatabaseBackend): boolean {
  return platform === 'web' && backendTried === 'auto'
}

/** Paths that never redirect to onboarding: onboarding itself and the developer gallery. */
function isOutsideShell(pathname: string): boolean {
  return pathname === '/onboarding' || pathname.startsWith('/onboarding/') || pathname.startsWith('/dev/')
}

/**
 * The path to replace the initial URL with, or null to keep it. Only applied once, at boot,
 * so the onboarding module can navigate to `/` when it finishes.
 */
export function initialRedirect(pathname: string, startRoute: StartRoute): string | null {
  if (startRoute === '/onboarding' && !isOutsideShell(pathname)) return '/onboarding'
  return null
}

/**
 * `?seed=demo` asks for the fictional sample data (screenshots, demos). `?seed=fresh` asks for a
 * fictional person, ship and contract only (onboarding done, empty registers). Anything else is inert.
 */
export function seedVariant(search: string): 'demo' | 'fresh' | null {
  try {
    const value = new URLSearchParams(search).get('seed')
    return value === 'demo' || value === 'fresh' ? value : null
  } catch {
    return null
  }
}

export function isSeedRequested(search: string): boolean {
  return seedVariant(search) !== null
}

// ---------------------------------------------------------------------------------------------
// App state: auto-lock and scheduler re-run
// ---------------------------------------------------------------------------------------------

type AppStateSecurity = AutoLockSecuritySettings & { autoLockMinutes: number }

export interface AppStateHandlerDeps {
  /**
   * The security setting as it is NOW (read at resume time, not at boot): Settings may have turned
   * the app lock on, or changed the timeout, while the app was running.
   */
  getSecurity: () => AppStateSecurity | Promise<AppStateSecurity>
  hasPin: () => Promise<boolean>
  lockAll: (scopes: LockScope[]) => void
  now?: () => string
  /** Called when the app returns to the foreground (scheduler re-check). */
  onResume?: () => void
}

/**
 * Returns the `appStateChange` handler: remembers when the app went to the background and, on
 * return, locks the protected scopes once `autoLockMinutes` have passed (shouldLockAfterBackground).
 */
export function createAppStateHandler(deps: AppStateHandlerDeps): (isActive: boolean) => Promise<void> {
  const now = deps.now ?? nowIso
  let hiddenAt: string | null = null
  return async (isActive) => {
    if (!isActive) {
      hiddenAt = now()
      return
    }
    const since = hiddenAt
    hiddenAt = null
    deps.onResume?.()
    let security: AppStateSecurity
    try {
      security = await deps.getSecurity()
    } catch (err) {
      reportWarning(err, { source: 'boot.autoLock' })
      return
    }
    const scopes = computeScopesToLock(security)
    if (scopes.length === 0) return
    if (!shouldLockAfterBackground(since, now(), security.autoLockMinutes)) return
    let pinExists = false
    try {
      pinExists = await deps.hasPin()
    } catch (err) {
      reportWarning(err, { source: 'boot.autoLock' })
    }
    if (pinExists) deps.lockAll(scopes)
  }
}

// ---------------------------------------------------------------------------------------------
// Background services
// ---------------------------------------------------------------------------------------------

export interface ServicesContext {
  db: Database
  settings: Settings
  hasPerson: boolean
}

/** What the scheduler pass reports back to the shell. */
export function applySchedulerResult(result: { autoBackup: string; showReminder: boolean; error?: unknown }): void {
  useShellStore.getState().setBackupReminder(result.showReminder)
  if (result.autoBackup === 'failed') {
    reportError(result.error ?? 'Automatic backup failed', { source: 'backup.scheduler' })
    toast({ message: i18n.t('shell:boot.backupFailed'), kind: 'error' })
  }
}

/**
 * Resolves once the browser is idle after boot (the first frame of the shell has painted), at the
 * latest after 2 s; on the next macrotask where requestIdleCallback is missing.
 */
export function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 2000 })
    else setTimeout(resolve, 0)
  })
}

/** Loads the backup module on demand and runs one scheduler pass. Exported for tests. */
export async function runBackupSchedulerPass(db: Database): Promise<void> {
  const { createBackupService } = await import('@/data/backup')
  applySchedulerResult(await createBackupService(db).runScheduler())
}

export interface CertificateMaintenanceDeps {
  /** Deletes old share-sheet copies from the cache (default `sweepShareCopies`). */
  sweepShareCopies?: () => Promise<number>
}

/**
 * Certificate upkeep after the first paint (data contract §6.3, §8): delete orphaned attachment rows
 * and files (a scan whose record is gone, a file whose save never finished), delete share-sheet
 * copies older than a day from the cache, then re-plan the expiry notifications. Each step is
 * guarded: failures are logged, never thrown. Exported for tests.
 */
export async function runCertificateMaintenance(db: Database, deps: CertificateMaintenanceDeps = {}): Promise<void> {
  try {
    const { cleanupOrphans, getDefaultAttachmentStore } = await import('@/data/attachments')
    await cleanupOrphans(db, getDefaultAttachmentStore())
  } catch (err) {
    reportError(err, { source: 'boot.attachmentCleanup' })
  }
  try {
    const sweep = deps.sweepShareCopies ?? (async () => (await import('@/data/platform/files')).sweepShareCopies())
    await sweep()
  } catch (err) {
    reportError(err, { source: 'boot.shareCopies' })
  }
  try {
    const { rescheduleCertificateAlerts } = await import('@/data/platform/certificateAlerts')
    await rescheduleCertificateAlerts(db)
  } catch (err) {
    reportError(err, { source: 'boot.certificateAlerts' })
  }
}

// ---------------------------------------------------------------------------------------------
// Notification taps
// ---------------------------------------------------------------------------------------------

/** What a tapped local notification carries (`ActionPerformed` from @capacitor/local-notifications). */
export interface NotificationTap {
  actionId?: string
  notification?: { extra?: unknown }
}

const CERTIFICATE_ID = /^[A-Za-z0-9_-]{1,64}$/
/** Routes a ship alert may open (`extra.shipHref`, data contract phase 3 §7). */
const SHIP_HREF = /^\/ship\/(equipment|certificates|checklists)\/[A-Za-z0-9_-]{1,64}$/

/**
 * The route a tapped notification opens: an expiry alert (`extra.certificateId`, data contract §8)
 * opens `/me/certificates/<id>`; a ship alert (`extra.shipHref`) opens its `/ship/...` route;
 * anything else (the backup reminder) opens nothing.
 */
export function notificationTapPath(tap: NotificationTap): string | null {
  const extra = tap.notification?.extra
  if (!extra || typeof extra !== 'object') return null
  const shipHref = (extra as Record<string, unknown>).shipHref
  if (typeof shipHref === 'string') return SHIP_HREF.test(shipHref) ? shipHref : null
  const id = (extra as Record<string, unknown>).certificateId
  if (typeof id !== 'string' || !CERTIFICATE_ID.test(id)) return null
  return `/me/certificates/${encodeURIComponent(id)}`
}

export interface NotificationTapDeps {
  addListener: (event: 'localNotificationActionPerformed', cb: (tap: NotificationTap) => void) => Promise<PluginListenerHandle>
  navigate: (path: string) => void
}

async function defaultNotificationTapDeps(): Promise<NotificationTapDeps> {
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  return {
    addListener: (event, cb) => LocalNotifications.addListener(event, cb),
    navigate: requestNavigation,
  }
}

/**
 * Listens for taps on local notifications (native only; Android keeps a tap that started the app
 * until a listener is added). Returns the stop function. Never throws.
 */
export function listenForNotificationTaps(deps?: NotificationTapDeps | Promise<NotificationTapDeps>): () => void {
  let stopped = false
  let handle: PluginListenerHandle | null = null
  Promise.resolve(deps ?? defaultNotificationTapDeps())
    .then((d) =>
      d.addListener('localNotificationActionPerformed', (tap) => {
        const path = notificationTapPath(tap)
        if (path) d.navigate(path)
      }),
    )
    .then(
      (h) => {
        if (stopped) void h.remove()
        else handle = h
      },
      (err: unknown) => reportWarning(err, { source: 'boot.notificationTap' }),
    )
  return () => {
    stopped = true
    void handle?.remove()
  }
}

/**
 * Default background services: the App listener at once, the backup scheduler (only once a
 * person exists) and the certificate upkeep after the first paint, through dynamic imports.
 */
export function startBackgroundServices(ctx: ServicesContext): () => void {
  // A person may be created later in this session (onboarding): ask again until one exists.
  let hasPerson = ctx.hasPerson
  const personExists = async (): Promise<boolean> => {
    if (!hasPerson) hasPerson = (await getFirstPerson(ctx.db)) !== null
    return hasPerson
  }
  let stopped = false
  const runScheduler = (): void => {
    afterFirstPaint()
      .then(() => (stopped ? false : personExists()))
      .then((exists) => (exists && !stopped ? runBackupSchedulerPass(ctx.db) : undefined))
      .catch((err: unknown) => reportError(err, { source: 'backup.scheduler' }))
  }
  runScheduler()
  afterFirstPaint()
    .then(() => (stopped ? undefined : runCertificateMaintenance(ctx.db)))
    .catch((err: unknown) => reportError(err, { source: 'boot.certificates' }))

  // The security setting is read fresh at each resume (Settings may have changed it since boot);
  // the boot value is the fallback if the read fails.
  let lastSecurity: Settings['security'] = ctx.settings.security
  const onAppState = createAppStateHandler({
    getSecurity: async () => {
      try {
        lastSecurity = (await getAllSettings(ctx.db)).security
      } catch (err) {
        reportWarning(err, { source: 'boot.autoLock' })
      }
      return lastSecurity
    },
    hasPin,
    lockAll: (scopes) => lockStore.getState().lockAll(scopes),
    onResume: runScheduler,
  })

  const stopTaps = isNative() ? listenForNotificationTaps() : () => undefined

  let handle: PluginListenerHandle | null = null
  App.addListener('appStateChange', ({ isActive }) => void onAppState(isActive)).then(
      (h) => {
        if (stopped) void h.remove()
        else handle = h
      },
      (err: unknown) => reportWarning(err, { source: 'boot.appState' }),
    )
  return () => {
    stopped = true
    stopTaps()
    void handle?.remove()
  }
}

// ---------------------------------------------------------------------------------------------
// boot()
// ---------------------------------------------------------------------------------------------

export interface BootDeps {
  initPlatform: () => Promise<InitPlatformResult>
  openDatabase: (options: { backend: DatabaseBackend }) => Promise<Database>
  getAllSettings: (db: Database) => Promise<Settings>
  hasPerson: (db: Database) => Promise<boolean>
  initI18n: (language: string) => Promise<unknown>
  applyTheme: (theme: ThemePreference) => void
  readMirrorTheme: () => ThemePreference
  hasPin: () => Promise<boolean>
  /** Reads the persisted PIN attempt count / cool-down into the shared guard (never throws). */
  hydrateAttempts: () => Promise<void>
  lockAll: (scopes: LockScope[]) => void
  setErrorSink: (db: Database) => void
  installGlobalErrorHandlers: () => void
  /** `location.search`; `?seed=demo` loads the fictional sample data. */
  search: string
  /** `search` is the URL query captured at boot (the router may rewrite `location` later). */
  seed: (db: Database, search: string) => Promise<void>
  startServices: (ctx: ServicesContext) => () => void
  /** True when the web store (jeep-sqlite) was attempted and failed inside initPlatform. */
  webStoreFailed: () => boolean
}

/**
 * jeep-sqlite on the web is OFF for now: jeep-sqlite 2.8.0 bundles an older sql.js glue that cannot
 * instantiate the sql.js 1.17 wasm served at /assets/sql-wasm.wasm (LinkError, and Emscripten's abort
 * leaves initWebStore() pending until initPlatform's 10 s timeout). The web build therefore uses the
 * sql.js fallback (image persisted to IndexedDB) directly. Android is unaffected (native SQLite).
 * Flip to true once the integrator serves a matching wasm (docs/integration-notes/shell.md, request 1).
 */
export const USE_JEEP_SQLITE_ON_WEB = false

async function defaultInitPlatform(): Promise<InitPlatformResult> {
  if (!isNative() && !USE_JEEP_SQLITE_ON_WEB) return { platform: 'web', backend: 'sqljs' }
  const { initPlatform } = await import('@/data/platform/initPlatform')
  const result = await initPlatform()
  if (result.platform === 'web' && result.backend === 'sqljs') webStoreFailed = true
  return result
}

/** True when jeep-sqlite was tried on the web and could not start (shows the storage notice). */
let webStoreFailed = false

async function defaultOpenDatabase(options: { backend: DatabaseBackend }): Promise<Database> {
  const { openDatabase } = await import('@/data/db/open')
  return openDatabase(options)
}

async function defaultSeed(db: Database, search: string): Promise<void> {
  const { isDemoLockRequested, seedDemo, seedDemoPin } = await import('./seed')
  await seedDemo(db, undefined, { meData: seedVariant(search) !== 'fresh' })
  if (isDemoLockRequested(search)) await seedDemoPin()
}

export const defaultBootDeps: BootDeps = {
  initPlatform: defaultInitPlatform,
  openDatabase: defaultOpenDatabase,
  getAllSettings,
  hasPerson: async (db) => (await getFirstPerson(db)) !== null,
  initI18n,
  applyTheme: (theme) => useThemeStore.getState().setTheme(theme),
  readMirrorTheme: readInitialTheme,
  hasPin,
  hydrateAttempts: hydrateLockGuard,
  lockAll: (scopes) => lockStore.getState().lockAll(scopes),
  setErrorSink,
  installGlobalErrorHandlers: () => {
    installGlobalErrorHandlers()
  },
  search: typeof location === 'undefined' ? '' : location.search,
  seed: defaultSeed,
  startServices: startBackgroundServices,
  webStoreFailed: () => webStoreFailed,
}

export async function boot(overrides: Partial<BootDeps> = {}): Promise<BootResult> {
  const deps: BootDeps = { ...defaultBootDeps, ...overrides }
  const bootErrors: BootIssue[] = []

  // Read the mirror first: applying the stored setting below overwrites it.
  const mirror = deps.readMirrorTheme()

  // a + b: platform and database.
  const platformResult = await deps.initPlatform()
  let backend = platformResult.backend
  let db: Database
  try {
    db = await deps.openDatabase({ backend })
  } catch (err) {
    if (!shouldRetryWithSqlJs(platformResult.platform, backend)) throw err
    reportError(err, { source: 'boot.openDatabase', backend })
    backend = 'sqljs'
    db = await deps.openDatabase({ backend })
  }
  if (platformResult.platform === 'web' && backend === 'sqljs' && (backend !== platformResult.backend || deps.webStoreFailed())) {
    bootErrors.push({ code: 'storage-fallback' })
  }
  deps.setErrorSink(db)
  deps.installGlobalErrorHandlers()

  // Fictional sample data, only on request.
  if (isSeedRequested(deps.search)) {
    try {
      await deps.seed(db, deps.search)
    } catch (err) {
      reportError(err, { source: 'boot.seed' })
      bootErrors.push({ code: 'seed', error: err })
    }
  }

  // c: settings, language, theme.
  const settings = await deps.getAllSettings(db)
  try {
    await deps.initI18n(settings.language)
  } catch (err) {
    reportError(err, { source: 'boot.i18n' })
    bootErrors.push({ code: 'i18n', error: err })
  }
  deps.applyTheme(resolveBootTheme(settings.theme, mirror))

  // d: security. The attempt guard is read before any lock screen can render.
  await deps.hydrateAttempts()
  try {
    const scopes = scopesToLockAtBoot(await deps.hasPin(), settings.security)
    if (scopes.length > 0) deps.lockAll(scopes)
  } catch (err) {
    reportError(err, { source: 'boot.security' })
    bootErrors.push({ code: 'security', error: err })
  }

  // e: start route.
  const hasPerson = await deps.hasPerson(db)
  const startRoute = decideStartRoute(hasPerson)

  // f: background services.
  let stop: () => void = () => undefined
  try {
    stop = deps.startServices({ db, settings, hasPerson })
  } catch (err) {
    reportError(err, { source: 'boot.services' })
    bootErrors.push({ code: 'services', error: err })
  }

  useShellStore.getState().setBackend(backend)
  return { db, repos, settings, startRoute, bootErrors, backend, platform: platformResult.platform, stop }
}
