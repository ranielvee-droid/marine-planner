/**
 * Screenshot / preview helper: `/backup?seed=demo&backupDemo=1` writes one real backup encrypted
 * with the demo-only password below (once per session), so the stored list shows an encrypted row
 * beside the automatic backup the boot scheduler writes for the demo profile.
 * Honoured in dev builds, and in production builds only together with the shell's `?seed=demo`
 * (how scripts/screenshots.mjs drives `vite preview`). The query is read once, when the route
 * table loads, because the shell strips `?seed=demo` from the URL after boot.
 */
export const BACKUP_DEMO_PASSWORD = 'demo-only-password'

export function backupDemoRequested(search: string, dev: boolean): boolean {
  const params = new URLSearchParams(search)
  if (params.get('backupDemo') !== '1') return false
  return dev || params.get('seed') === 'demo'
}

let requested = false
let consumed = false

/** Called from routes.tsx with `location.search` at module load. */
export function captureBackupDemo(search: string, dev: boolean): void {
  if (backupDemoRequested(search, dev)) requested = true
}

/** True once per session when the demo was requested. */
export function takeBackupDemo(): boolean {
  if (!requested || consumed) return false
  consumed = true
  return true
}
