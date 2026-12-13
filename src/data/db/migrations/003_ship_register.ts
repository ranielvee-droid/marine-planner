import type { Migration } from './Migration'

/**
 * Schema v3 (Phase 3, "Ship"): the LSA/FFA register with tracked dates and a service log,
 * inspection checklists (per-ship templates and dated records), defects, and ship certificates
 * with survey windows. See docs/phase-3/data-contract.md for the column meanings.
 *
 * Every table carries `ship_id` → ship ON DELETE CASCADE: ship records belong to the ship, never
 * to the person, and go with it. Child rows also reference their parent together with `ship_id`
 * (a composite foreign key on a UNIQUE (id, ship_id) index), so a due, a log entry or a checklist
 * line can never point at a parent on another ship. Defects keep their history: deleting the
 * equipment or the checklist record only clears the link (ON DELETE SET NULL). Records keep a
 * snapshot of the template, so deleting a template only clears `template_id`.
 *
 * Photos and scans are rows in `attachment` (owner_table 'lsa_item' | 'checklist_record_item' |
 * 'defect' | 'ship_certificate').
 */
export const SCHEMA_V3_SQL = `
CREATE TABLE lsa_item (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'lsa',
  type_key TEXT,
  custom_type TEXT,
  location TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  serial_number TEXT,
  make_model TEXT,
  manufacture_date TEXT,
  status_override TEXT NOT NULL DEFAULT 'none',
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_lsa_item_ship ON lsa_item(id, ship_id);
CREATE TABLE lsa_due (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  custom_label TEXT,
  mode TEXT NOT NULL DEFAULT 'interval',
  interval_months INTEGER,
  last_done_date TEXT,
  expiry_date TEXT,
  override_next_due TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (item_id, ship_id) REFERENCES lsa_item(id, ship_id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ux_lsa_due_ship ON lsa_due(id, ship_id);
CREATE TABLE lsa_service_log (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES lsa_item(id) ON DELETE CASCADE,
  due_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  done_date TEXT NOT NULL,
  done_by TEXT,
  note TEXT,
  due_date_before TEXT,
  next_due_after TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (due_id, ship_id) REFERENCES lsa_due(id, ship_id) ON DELETE CASCADE
);
CREATE TABLE checklist_template (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'lsa',
  frequency TEXT NOT NULL DEFAULT 'weekly',
  title TEXT NOT NULL DEFAULT '',
  preset_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_checklist_template_ship ON checklist_template(id, ship_id);
CREATE TABLE checklist_template_item (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  template_id TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  section TEXT,
  text TEXT NOT NULL DEFAULT '',
  linked_type_key TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (template_id, ship_id) REFERENCES checklist_template(id, ship_id) ON DELETE CASCADE
);
CREATE TABLE checklist_record (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  template_id TEXT REFERENCES checklist_template(id) ON DELETE SET NULL,
  template_title TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'lsa',
  frequency TEXT NOT NULL DEFAULT 'weekly',
  performed_date TEXT NOT NULL,
  performed_time TEXT,
  zone_offset_minutes INTEGER NOT NULL DEFAULT 0,
  performed_by TEXT NOT NULL DEFAULT '',
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX ux_checklist_record_ship ON checklist_record(id, ship_id);
CREATE TABLE checklist_record_item (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  record_id TEXT NOT NULL,
  template_item_id TEXT REFERENCES checklist_template_item(id) ON DELETE SET NULL,
  position INTEGER NOT NULL DEFAULT 0,
  section TEXT,
  text TEXT NOT NULL DEFAULT '',
  result TEXT NOT NULL DEFAULT 'ok',
  note TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  FOREIGN KEY (record_id, ship_id) REFERENCES checklist_record(id, ship_id) ON DELETE CASCADE
);
CREATE TABLE defect (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  lsa_item_id TEXT REFERENCES lsa_item(id) ON DELETE SET NULL,
  checklist_record_item_id TEXT REFERENCES checklist_record_item(id) ON DELETE SET NULL,
  opened_date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  closed_date TEXT,
  closing_note TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE ship_certificate (
  id TEXT PRIMARY KEY,
  ship_id TEXT NOT NULL REFERENCES ship(id) ON DELETE CASCADE,
  type_key TEXT,
  custom_name TEXT,
  number TEXT NOT NULL DEFAULT '',
  issuing_authority TEXT,
  issue_date TEXT,
  expiry_date TEXT,
  no_expiry INTEGER NOT NULL DEFAULT 0,
  survey_mode TEXT NOT NULL DEFAULT 'none',
  intermediate_year INTEGER,
  window_overrides_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_lsa_item_ship ON lsa_item(ship_id);
CREATE INDEX idx_lsa_due_item ON lsa_due(item_id, ship_id);
CREATE INDEX idx_lsa_due_ship ON lsa_due(ship_id);
CREATE INDEX idx_lsa_log_due ON lsa_service_log(due_id, ship_id);
CREATE INDEX idx_lsa_log_item ON lsa_service_log(item_id);
CREATE INDEX idx_lsa_log_ship ON lsa_service_log(ship_id);
CREATE INDEX idx_checklist_template_ship ON checklist_template(ship_id);
CREATE INDEX idx_checklist_template_item_template ON checklist_template_item(template_id, ship_id);
CREATE INDEX idx_checklist_template_item_ship ON checklist_template_item(ship_id);
CREATE INDEX idx_checklist_record_ship ON checklist_record(ship_id, performed_date);
CREATE INDEX idx_checklist_record_template ON checklist_record(template_id);
CREATE INDEX idx_checklist_record_item_record ON checklist_record_item(record_id, ship_id);
CREATE INDEX idx_checklist_record_item_template_item ON checklist_record_item(template_item_id);
CREATE INDEX idx_checklist_record_item_ship ON checklist_record_item(ship_id);
CREATE INDEX idx_defect_ship ON defect(ship_id);
CREATE INDEX idx_defect_lsa_item ON defect(lsa_item_id);
CREATE INDEX idx_defect_record_item ON defect(checklist_record_item_id);
CREATE INDEX idx_ship_certificate_ship ON ship_certificate(ship_id);
`

export const shipRegisterMigration: Migration = {
  version: 3,
  name: 'ship_register',
  async up(tx) {
    await tx.exec(SCHEMA_V3_SQL)
  },
}
