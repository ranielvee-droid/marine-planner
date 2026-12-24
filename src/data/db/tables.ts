/**
 * The only table names that may ever be interpolated into SQL text (values always go through
 * positional `?` parameters). Later phases append to this list by migration.
 */
export const TABLES = [
  'person',
  'ship',
  'ship_assignment',
  'watch_schedule',
  'app_setting',
  'error_log',
  'backup_log',
  'attachment',
  // v2 (Phase 2, Me)
  'person_profile',
  'next_of_kin',
  'employer',
  'bank_account',
  'certificate',
  'sea_service_entry',
  'home_leave_plan',
  // v3 (Phase 3, Ship) added nine ship-register tables; v4 dropped them (scope change, 14 Dec 2026).
  // v5: the duty calendar
  'job_order',
  // v6: the navigation log
  'nav_log',
  // v7: the hours of rest record
  'rest_day',
  // v8: exam study
  'study_question',
  'study_progress',
  'study_answer',
  // v9: mock exams
  'study_exam',
  // v10: the COLREGs picture quiz
  'colregs_answer',
] as const

export type TableName = (typeof TABLES)[number]

/** Tables carried by a backup, in foreign-key insertion order (error_log and backup_log stay local). */
export const BACKUP_TABLES: readonly TableName[] = [
  'person',
  'ship',
  'ship_assignment',
  'watch_schedule',
  'app_setting',
  'attachment',
  'person_profile',
  'next_of_kin',
  'employer',
  'bank_account',
  'certificate',
  'sea_service_entry',
  'home_leave_plan',
  'job_order',
  'nav_log',
  'rest_day',
  'study_question',
  'study_progress',
  'study_answer',
  'study_exam',
  'colregs_answer',
]

export function isTableName(value: unknown): value is TableName {
  return typeof value === 'string' && (TABLES as readonly string[]).includes(value)
}

export function assertTableName(value: string): TableName {
  if (!isTableName(value)) throw new RangeError(`Unknown table "${value}"`)
  return value
}

/** Identifier-like strings only (owner_table values, column names from maps). */
export const IDENTIFIER_PATTERN = /^[a-z][a-z0-9_]{0,63}$/

export function isIdentifier(value: unknown): value is string {
  return typeof value === 'string' && IDENTIFIER_PATTERN.test(value)
}
