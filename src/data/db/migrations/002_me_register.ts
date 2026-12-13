import type { Migration } from './Migration'

/**
 * Schema v2 (Phase 2, "Me"): personal profile, next of kin, agency and principal, bank details,
 * the certificate register, manual sea service and the home-leave planner. Ships gain GRT and kW.
 * See docs/phase-2/data-contract.md for the column meanings.
 *
 * `certificate.superseded_by_id` is DEFERRABLE INITIALLY DEFERRED: a renewed record points at a
 * newer row, and a restore inserts rows in creation order (old before new) inside one transaction.
 */
export const SCHEMA_V2_SQL = `
ALTER TABLE ship ADD COLUMN grt REAL;
ALTER TABLE ship ADD COLUMN kw REAL;

CREATE TABLE person_profile (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL UNIQUE REFERENCES person(id) ON DELETE CASCADE,
  date_of_birth TEXT,
  place_of_birth TEXT,
  nationality TEXT,
  sex TEXT,
  height_cm REAL,
  weight_kg REAL,
  blood_type TEXT,
  photo_attachment_id TEXT,
  address TEXT,
  mobile TEXT,
  email TEXT,
  crew_id TEXT,
  coverall_size TEXT,
  boilersuit_size TEXT,
  shoe_size TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE next_of_kin (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '',
  relationship TEXT,
  address TEXT,
  phone TEXT,
  phone_alt TEXT,
  email TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE employer (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  address TEXT,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE bank_account (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL DEFAULT '',
  account_name TEXT,
  account_number TEXT,
  branch TEXT,
  swift TEXT,
  allotment_notes TEXT,
  is_primary INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE certificate (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  type_key TEXT,
  custom_type TEXT,
  category TEXT NOT NULL DEFAULT 'other',
  number TEXT NOT NULL DEFAULT '',
  title TEXT,
  issuing_authority TEXT,
  place_of_issue TEXT,
  training_centre TEXT,
  course_start_date TEXT,
  course_end_date TEXT,
  issue_date TEXT,
  expiry_date TEXT,
  no_expiry INTEGER NOT NULL DEFAULT 0,
  revalidation_date TEXT,
  grade TEXT,
  workflow TEXT NOT NULL DEFAULT 'none',
  original_location TEXT NOT NULL DEFAULT 'with_me',
  original_location_note TEXT,
  superseded_by_id TEXT REFERENCES certificate(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE sea_service_entry (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  vessel_name TEXT NOT NULL DEFAULT '',
  vessel_type TEXT,
  flag TEXT,
  company TEXT,
  grt REAL,
  kw REAL,
  rank TEXT NOT NULL DEFAULT '',
  sign_on_date TEXT,
  sign_off_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE home_leave_plan (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES person(id) ON DELETE CASCADE,
  assignment_id TEXT REFERENCES ship_assignment(id) ON DELETE SET NULL,
  leave_start_date TEXT,
  planned_leave_days INTEGER,
  leave_end_date TEXT,
  target_joining_date TEXT,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_next_of_kin_person ON next_of_kin(person_id);
CREATE INDEX idx_employer_person ON employer(person_id);
CREATE INDEX idx_bank_account_person ON bank_account(person_id);
CREATE INDEX idx_certificate_person ON certificate(person_id);
CREATE INDEX idx_certificate_superseded ON certificate(superseded_by_id);
CREATE INDEX idx_sea_service_person ON sea_service_entry(person_id);
CREATE INDEX idx_home_leave_person ON home_leave_plan(person_id);
`

export const meRegisterMigration: Migration = {
  version: 2,
  name: 'me_register',
  async up(tx) {
    await tx.exec(SCHEMA_V2_SQL)
  },
}
