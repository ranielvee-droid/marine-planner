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
