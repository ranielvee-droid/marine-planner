import type { Migration } from './Migration'

/**
 * Schema v4: the owner removed the Phase 3 ship features on 14 Dec 2026 (docs/scope-change-2026-12-14.md).
 * Drops every table that migration 3 added, with the data that only those features used:
 *
 * - the attachment rows they owned (equipment, checklist-line and defect photos, ship certificate
 *   scans). The files have no row afterwards, so `cleanupOrphans` removes them at the next boot;
 * - the settings `shipAlerts` and `checklists`, and the unsaved checklist drafts (`draft.checklist.*`).
 *
 * Migration 3 changed no existing table (GRT and kW came with migration 2), so `ship` and the other
 * tables stay as they are. The ship's particulars and the contracts are untouched.
 *
 * Frozen like every shipped migration: the lists below are copied here on purpose, so later code
 * changes never change what this step does.
 */

/** Tables added by migration 3, children before parents (the order they are dropped in). */
export const TABLES_DROPPED_IN_V4 = [
  'defect',
  'checklist_record_item',
  'checklist_record',
  'checklist_template_item',
  'checklist_template',
  'lsa_service_log',
  'lsa_due',
  'lsa_item',
  'ship_certificate',
] as const

/** Settings that only the removed features read. */
export const SETTING_KEYS_DROPPED_IN_V4 = ['shipAlerts', 'checklists'] as const

/** Prefix of the `app_setting` keys that held unsaved checklist runs. */
export const SETTING_PREFIX_DROPPED_IN_V4 = 'draft.checklist.'

const quoted = (values: readonly string[]): string => values.map((v) => `'${v}'`).join(', ')

export const SCHEMA_V4_SQL = `
DELETE FROM attachment WHERE owner_table IN (${quoted(TABLES_DROPPED_IN_V4)});
DELETE FROM app_setting WHERE key IN (${quoted(SETTING_KEYS_DROPPED_IN_V4)}) OR substr(key, 1, ${SETTING_PREFIX_DROPPED_IN_V4.length}) = '${SETTING_PREFIX_DROPPED_IN_V4}';
${TABLES_DROPPED_IN_V4.map((table) => `DROP TABLE IF EXISTS ${table};`).join('\n')}
`

export const removeShipRegisterMigration: Migration = {
  version: 4,
  name: 'remove_ship_register',
  async up(tx) {
    await tx.exec(SCHEMA_V4_SQL)
  },
}
