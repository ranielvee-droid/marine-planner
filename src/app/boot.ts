/**
 * Boot sequence (docs/architecture.md §3). `boot()` runs once behind `<BootGate/>`:
 *
 *   a. initPlatform()            jeep-sqlite + initWebStore on web; never throws
 *   b. openDatabase({ backend }) migrate inside; on web a failing jeep-sqlite open retries with sql.js
 *      setErrorSink(db) + installGlobalErrorHandlers()
 *   (dev seed: only when the URL carries ?seed=demo; see seed.ts)
 *   c. settings -> initI18n(language) -> theme (setting wins over the localStorage mirror, except `auto`)
 *   d. security: lock the scopes the settings protect when a PIN exists
 *   e. start route: no person -> /onboarding
 *   f. background services: backup scheduler, app-state listener (auto-lock + scheduler re-run),
 *      theme persistence lives in SettingsProvider.
 *
 * Every dependency is injectable so the sequence and its decisions are unit-testable.
 */
import type { PluginListenerHandle } from '@capacitor/core'

import type { Database } from '@/data/db/Database'
import { createBackupService } from '@/data/backup'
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
import { i18n, initI18n } from '@/i18n'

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

/** `?seed=demo` asks for the fictional sample data (screenshots, demos). Anything else is inert. */
export function isSeedRequested(search: string): boolean {
  try {
    return new URLSearchParams(search).get('seed') === 'demo'
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------------------------
// App state: auto-lock and scheduler re-run
// ---------------------------------------------------------------------------------------------

export interface AppStateHandlerDeps {
  getSecurity: () => AutoLockSecuritySettings & { autoLockMinutes: number }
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
    const security = deps.getSecurity()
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

/** Default background services: backup scheduler (only once a person exists) and the App listener. */
export function startBackgroundServices(ctx: ServicesContext): () => void {
  const service = createBackupService(ctx.db)
  const runScheduler = (): void => {
    if (!ctx.hasPerson) return
    service.runScheduler().then(applySchedulerResult, (err: unknown) => reportError(err, { source: 'backup.scheduler' }))
  }
  runScheduler()

  // Read the current security setting at each resume: Settings may have changed it since boot.
  let security: Settings['security'] = ctx.settings.security
  const refreshSecurity = (): void => {
    void getAllSettings(ctx.db).then(
      (s) => {
        security = s.security
      },
      () => undefined,
    )
  }
  const onAppState = createAppStateHandler({
    getSecurity: () => security,
    hasPin,
    lockAll: (scopes) => lockStore.getState().lockAll(scopes),
    onResume: () => {
      refreshSecurity()
      runScheduler()
    },
  })

  let handle: PluginListenerHandle | null = null
  let stopped = false
  void import('@capacitor/app')
    .then(({ App }) => App.addListener('appStateChange', ({ isActive }) => void onAppState(isActive)))
    .then(
      (h) => {
        if (stopped) void h.remove()
        else handle = h
      },
      (err: unknown) => reportWarning(err, { source: 'boot.appState' }),
    )
  return () => {
    stopped = true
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
  lockAll: (scopes: LockScope[]) => void
  setErrorSink: (db: Database) => void
  installGlobalErrorHandlers: () => void
  /** `location.search`; `?seed=demo` loads the fictional sample data. */
  search: string
  seed: (db: Database) => Promise<void>
  startServices: (ctx: ServicesContext) => () => void
}

async function defaultInitPlatform(): Promise<InitPlatformResult> {
  const { initPlatform } = await import('@/data/platform/initPlatform')
  return initPlatform()
}

async function defaultOpenDatabase(options: { backend: DatabaseBackend }): Promise<Database> {
  const { openDatabase } = await import('@/data/db/open')
  return openDatabase(options)
}

async function defaultSeed(db: Database): Promise<void> {
  const { seedDemo } = await import('./seed')
  await seedDemo(db)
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
  lockAll: (scopes) => lockStore.getState().lockAll(scopes),
  setErrorSink,
  installGlobalErrorHandlers: () => {
    installGlobalErrorHandlers()
  },
  search: typeof location === 'undefined' ? '' : location.search,
  seed: defaultSeed,
  startServices: startBackgroundServices,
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
  if (platformResult.platform === 'web' && backend === 'sqljs') bootErrors.push({ code: 'storage-fallback' })
  deps.setErrorSink(db)
  deps.installGlobalErrorHandlers()

  // Fictional sample data, only on request.
  if (isSeedRequested(deps.search)) {
    try {
      await deps.seed(db)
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

  // d: security.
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
