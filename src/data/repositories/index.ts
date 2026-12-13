/**
 * Repositories (docs/architecture.md §4.4). Every function takes the `Database` (or the
 * `Transaction` from `db.transaction()`) as its first parameter; the `*Repo` objects group the
 * same functions by table for discoverability.
 */
export type { Executor } from './_shared'
export { withTransaction } from './_shared'
export * from './persons'
export * from './ships'
export * from './assignments'
export * from './watchSchedules'
export * from './settings'
export * from './errorLog'
export * from './backupLog'
export * from './attachments'
// Phase 2 (schema v2): the Me section
export * from './personProfiles'
export * from './nextOfKin'
export * from './employers'
export * from './bankAccounts'
export * from './certificates'
export * from './seaServiceEntries'
export * from './homeLeavePlans'
// Phase 3 (schema v3): the ship's register
export * from './lsaItems'
export * from './lsaDues'
export * from './checklists'
export * from './defects'
export * from './shipCertificates'
