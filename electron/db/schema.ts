import type { Database } from 'sql.js';
import { randomUUID } from 'node:crypto';
import { SEED_TEST_GROUPS, SEED_TEST_PACKAGES } from '../../src/shared/seedTests';

/**
 * Shared SQLite schema used identically by Electron desktop (`SqliteStore`)
 * and the browser web app (`WebSqliteStore`).
 */
export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  lab_name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phones TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  nabl_number TEXT NOT NULL DEFAULT '',
  footer_text TEXT NOT NULL DEFAULT '',
  footer_right_text TEXT NOT NULL DEFAULT '',
  logo_data_url TEXT NOT NULL DEFAULT '',
  banner_data_url TEXT NOT NULL DEFAULT '',
  watermark_data_url TEXT NOT NULL DEFAULT '',
  watermark_enabled INTEGER NOT NULL DEFAULT 0,
  watermark_opacity REAL NOT NULL DEFAULT 0.08,
  watermark_mode TEXT NOT NULL DEFAULT 'off',
  watermark_text TEXT NOT NULL DEFAULT '',
  watermark_font_family TEXT NOT NULL DEFAULT 'Arial, Helvetica, sans-serif',
  watermark_font_size_px INTEGER NOT NULL DEFAULT 48,
  watermark_font_weight TEXT NOT NULL DEFAULT 'bold',
  watermark_color TEXT NOT NULL DEFAULT '#64748b',
  watermark_angle_deg INTEGER NOT NULL DEFAULT -32,
  doctor_name TEXT NOT NULL DEFAULT '',
  doctor_qualification TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT NOT NULL DEFAULT '',
  dual_signature_enabled INTEGER NOT NULL DEFAULT 0,
  tech_name TEXT NOT NULL DEFAULT '',
  tech_qualification TEXT NOT NULL DEFAULT '',
  tech_signature_data_url TEXT NOT NULL DEFAULT '',
  show_signature_default INTEGER NOT NULL DEFAULT 1,
  letterhead_default INTEGER NOT NULL DEFAULT 1,
  paper_size TEXT NOT NULL DEFAULT 'A4',
  orientation TEXT NOT NULL DEFAULT 'portrait',
  margin_top_mm REAL NOT NULL DEFAULT 10,
  margin_bottom_mm REAL NOT NULL DEFAULT 10,
  margin_left_mm REAL NOT NULL DEFAULT 12,
  margin_right_mm REAL NOT NULL DEFAULT 12,
  letterhead_top_margin_mm REAL NOT NULL DEFAULT 36,
  letterhead_bottom_margin_mm REAL NOT NULL DEFAULT 22,
  letterhead_left_margin_mm REAL NOT NULL DEFAULT 12,
  letterhead_right_margin_mm REAL NOT NULL DEFAULT 12,
  font_family TEXT NOT NULL DEFAULT 'Arial, Helvetica, sans-serif',
  font_size_pt REAL NOT NULL DEFAULT 10.5,
  row_density TEXT NOT NULL DEFAULT 'normal',
  header_style TEXT NOT NULL DEFAULT 'classic_split',
  accent_color TEXT NOT NULL DEFAULT '#1e4fc2',
  show_qr_code INTEGER NOT NULL DEFAULT 1,
  show_barcode INTEGER NOT NULL DEFAULT 1,
  show_test_method INTEGER NOT NULL DEFAULT 0,
  show_page_numbers INTEGER NOT NULL DEFAULT 1,
  show_collected_reported_times INTEGER NOT NULL DEFAULT 1,
  show_draft_watermark INTEGER NOT NULL DEFAULT 1,
  receipt_format_default TEXT NOT NULL DEFAULT 'a5',
  barcode_width_mm REAL NOT NULL DEFAULT 50,
  barcode_height_mm REAL NOT NULL DEFAULT 25,
  uid_prefix TEXT NOT NULL DEFAULT '',
  next_uid INTEGER NOT NULL DEFAULT 45001,
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
  next_invoice_no INTEGER NOT NULL DEFAULT 1001,
  full_page_image_data_url TEXT NOT NULL DEFAULT '',
  letterhead_templates_json TEXT NOT NULL DEFAULT '[]',
  header_height_mm REAL NOT NULL DEFAULT 10,
  footer_height_mm REAL NOT NULL DEFAULT 10,
  side_padding_mm REAL NOT NULL DEFAULT 5,
  signature_on_letterhead INTEGER NOT NULL DEFAULT 1,
  doctor_name_on_letterhead INTEGER NOT NULL DEFAULT 1,
  signature_on_plain INTEGER NOT NULL DEFAULT 1,
  doctor_name_on_plain INTEGER NOT NULL DEFAULT 1,
  font_size_px INTEGER NOT NULL DEFAULT 10,
  line_spacing REAL NOT NULL DEFAULT 0,
  abnormal_value_style TEXT NOT NULL DEFAULT 'bold',
  abnormal_symbol_style TEXT NOT NULL DEFAULT 'letters',
  abnormal_color_scheme TEXT NOT NULL DEFAULT 'red-blue',
  signatories_json TEXT NOT NULL DEFAULT '[]',
  invoice_header_json TEXT NOT NULL DEFAULT '{}',
  tax_enabled INTEGER NOT NULL DEFAULT 0,
  tax_mode TEXT NOT NULL DEFAULT 'exempt',
  gst_percent REAL NOT NULL DEFAULT 0,
  gstin TEXT NOT NULL DEFAULT '',
  state_name TEXT NOT NULL DEFAULT '',
  qr_include_header INTEGER NOT NULL DEFAULT 1,
  qr_show_signature INTEGER NOT NULL DEFAULT 1,
  qr_show_tech_signature INTEGER NOT NULL DEFAULT 1,
  qr_show_watermark INTEGER NOT NULL DEFAULT 0,
  qr_show_barcode INTEGER NOT NULL DEFAULT 1,
  qr_show_patient_qr INTEGER NOT NULL DEFAULT 1,
  qr_show_times INTEGER NOT NULL DEFAULT 1,
  qr_show_test_method INTEGER NOT NULL DEFAULT 0,
  qr_show_footer INTEGER NOT NULL DEFAULT 1,
  payment_upi_id TEXT NOT NULL DEFAULT '',
  payment_upi_name TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  bank_account_holder TEXT NOT NULL DEFAULT '',
  bank_account_number TEXT NOT NULL DEFAULT '',
  bank_ifsc TEXT NOT NULL DEFAULT '',
  bank_branch TEXT NOT NULL DEFAULT '',
  accepted_payment_methods TEXT NOT NULL DEFAULT 'Cash, UPI (GPay / PhonePe / Paytm), Card, Net Banking / NEFT / IMPS, Cheque',
  print_layout_default TEXT NOT NULL DEFAULT 'separate',
  show_department_header INTEGER NOT NULL DEFAULT 1,
  share_templates_json TEXT NOT NULL DEFAULT '{}',
  barcode_sheet_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS referers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  referer_type TEXT NOT NULL DEFAULT 'Doctor',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  clinic TEXT NOT NULL DEFAULT '',
  commission_percent REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  show_name_in_report INTEGER NOT NULL DEFAULT 1,
  partner_price_enabled INTEGER NOT NULL DEFAULT 0,
  partner_discount_percent REAL NOT NULL DEFAULT 0,
  letterhead_enabled INTEGER NOT NULL DEFAULT 0,
  letterhead_data_url TEXT NOT NULL DEFAULT '',
  letterhead_files_json TEXT NOT NULL DEFAULT '[]',
  letterhead_header_cm REAL NOT NULL DEFAULT 4.0,
  letterhead_footer_cm REAL NOT NULL DEFAULT 2.5,
  partner_booking_enabled INTEGER NOT NULL DEFAULT 0,
  partner_login_enabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_groups (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  name_on_report TEXT NOT NULL DEFAULT '',
  report_type TEXT NOT NULL DEFAULT 'PARAMETERS',
  default_plain_text TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  mrp REAL NOT NULL DEFAULT 0,
  partner_price REAL NOT NULL DEFAULT 0,
  sample_type TEXT NOT NULL DEFAULT '',
  default_method TEXT NOT NULL DEFAULT '',
  default_remarks TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_parameters (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  code TEXT NOT NULL,
  section_heading TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  input_type TEXT NOT NULL DEFAULT 'numeric',
  options_json TEXT NOT NULL DEFAULT '[]',
  formula TEXT NOT NULL DEFAULT '',
  formula_decimals INTEGER,
  is_section_label INTEGER NOT NULL DEFAULT 0,
  interpretation_html TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS parameter_reference_ranges (
  id TEXT PRIMARY KEY,
  parameter_id TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'Any',
  age_min_days INTEGER NOT NULL DEFAULT 0,
  age_max_days INTEGER NOT NULL DEFAULT 45000,
  low REAL,
  high REAL,
  display_text TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_packages (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  mrp REAL NOT NULL DEFAULT 0,
  partner_price REAL NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS package_items (
  id TEXT PRIMARY KEY,
  package_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  full_name TEXT NOT NULL,
  age REAL NOT NULL DEFAULT 0,
  age_unit TEXT NOT NULL DEFAULT 'Years',
  gender TEXT NOT NULL DEFAULT 'Male',
  mobile TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  care_of TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL,
  invoice_no TEXT NOT NULL,
  snap_uid TEXT NOT NULL,
  snap_title TEXT NOT NULL DEFAULT '',
  snap_full_name TEXT NOT NULL,
  snap_age REAL NOT NULL DEFAULT 0,
  snap_age_unit TEXT NOT NULL DEFAULT 'Years',
  snap_gender TEXT NOT NULL DEFAULT 'Male',
  snap_mobile TEXT NOT NULL DEFAULT '',
  snap_email TEXT NOT NULL DEFAULT '',
  snap_address TEXT NOT NULL DEFAULT '',
  snap_care_of TEXT NOT NULL DEFAULT '',
  referer_id TEXT,
  referer_name TEXT NOT NULL DEFAULT 'SELF',
  doctor_name TEXT NOT NULL DEFAULT '',
  partner_price_applied INTEGER NOT NULL DEFAULT 0,
  is_home_collection INTEGER NOT NULL DEFAULT 0,
  collection_slot TEXT NOT NULL DEFAULT '',
  collection_address TEXT NOT NULL DEFAULT '',
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  tax_mode TEXT NOT NULL DEFAULT 'exempt',
  tax_percent REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  visit_date TEXT NOT NULL,
  report_token TEXT NOT NULL DEFAULT '',
  print_mode TEXT NOT NULL DEFAULT 'separate',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS visit_billing_items (
  id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  item_type TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit_price REAL NOT NULL DEFAULT 0,
  item_discount REAL NOT NULL DEFAULT 0,
  net_amount REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS visit_tests (
  id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  billing_item_id TEXT NOT NULL,
  group_code TEXT NOT NULL,
  group_name TEXT NOT NULL,
  name_on_report TEXT NOT NULL DEFAULT '',
  report_type TEXT NOT NULL DEFAULT 'PARAMETERS',
  plain_text_content TEXT NOT NULL DEFAULT '',
  start_on_new_page INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT '',
  sample_type TEXT NOT NULL DEFAULT '',
  default_method TEXT NOT NULL DEFAULT '',
  mrp REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  approved INTEGER NOT NULL DEFAULT 0,
  approved_at TEXT,
  approved_by TEXT NOT NULL DEFAULT '',
  sample_collected INTEGER NOT NULL DEFAULT 0,
  sample_collected_at TEXT,
  collected_by TEXT NOT NULL DEFAULT '',
  completed_at TEXT,
  remarks TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_results (
  id TEXT PRIMARY KEY,
  visit_test_id TEXT NOT NULL,
  parameter_id TEXT NOT NULL,
  parameter_code TEXT NOT NULL,
  parameter_name TEXT NOT NULL,
  section_heading TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  input_type TEXT NOT NULL DEFAULT 'numeric',
  options_json TEXT NOT NULL DEFAULT '[]',
  formula TEXT NOT NULL DEFAULT '',
  formula_decimals INTEGER,
  is_section_label INTEGER NOT NULL DEFAULT 0,
  interpretation_html TEXT NOT NULL DEFAULT '',
  value TEXT NOT NULL DEFAULT '',
  flag TEXT NOT NULL DEFAULT 'normal',
  ref_display TEXT NOT NULL DEFAULT '',
  ref_low REAL,
  ref_high REAL,
  note TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  visit_id TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'Cash',
  is_refund INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  summary TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'Admin',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS qc_controls (
  id TEXT PRIMARY KEY,
  test_name TEXT NOT NULL,
  parameter_name TEXT NOT NULL,
  control_level TEXT NOT NULL DEFAULT 'Normal',
  lot_number TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  target_mean REAL NOT NULL DEFAULT 0,
  sd REAL NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS qc_entries (
  id TEXT PRIMARY KEY,
  control_id TEXT NOT NULL,
  measured_value REAL NOT NULL,
  z_score REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'in_control',
  run_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_patients_mobile ON patients(mobile);
CREATE INDEX IF NOT EXISTS idx_patients_uid ON patients(uid);
CREATE INDEX IF NOT EXISTS idx_visits_date ON visits(visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_visit_tests_visit ON visit_tests(visit_id);
CREATE INDEX IF NOT EXISTS idx_test_results_vt ON test_results(visit_test_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_qc_entries_control ON qc_entries(control_id);

CREATE TABLE IF NOT EXISTS recent_history (
  scope TEXT NOT NULL,
  value TEXT NOT NULL,
  used_at TEXT NOT NULL,
  PRIMARY KEY (scope, value)
);

CREATE TABLE IF NOT EXISTS sync_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function seedDefaultLabSettings(db: Database, now: string): void {
  const stmt = db.prepare('SELECT id FROM settings LIMIT 1');
  const exists = stmt.step();
  stmt.free();
  if (exists) return;
  db.run(
    `INSERT INTO settings (
      id, lab_name, tagline, address, phones, email, website,
      doctor_name, doctor_qualification, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'default-lab-settings',
      'Report-X Diagnostic Laboratory',
      'Accurate Reports | Healthier Tomorrow',
      'Main Market Road, City Center',
      '+91 75298 36605',
      'harman56605@gmail.com',
      '',
      'Dr. Pathologist, MD',
      'Consultant Pathologist',
      now,
      now,
    ],
  );
}

export function seedCatalogueInDb(
  db: Database,
  queryAll: <T>(sql: string) => T[],
  queryOne: <T>(sql: string) => T | null,
  now: string,
): { addedGroups: number; addedPackages: number; totalGroups: number } {
  const existingRows = queryAll<{ id: string; code: string }>('SELECT id, code FROM test_groups');
  const groupIdByCode = new Map<string, string>(existingRows.map((r) => [r.code, r.id]));
  let addedGroups = 0;
  let addedPackages = 0;

  db.run('BEGIN TRANSACTION');
  try {
    for (const grp of SEED_TEST_GROUPS) {
      if (groupIdByCode.has(grp.code)) continue;
      addedGroups += 1;
      const groupId = randomUUID();
      groupIdByCode.set(grp.code, groupId);
      db.run(
        `INSERT INTO test_groups (
          id, code, name, name_on_report, report_type, default_plain_text, category, mrp, partner_price,
          sample_type, default_method, default_remarks, active, created_at, updated_at, sync_dirty
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0)`,
        [
          groupId,
          grp.code,
          grp.name,
          grp.nameOnReport ?? '',
          grp.reportType ?? 'PARAMETERS',
          grp.defaultPlainText ?? '',
          grp.category,
          grp.mrp,
          grp.partnerPrice,
          grp.sampleType,
          grp.defaultMethod,
          grp.defaultRemarks ?? '',
          now,
          now,
        ],
      );

      grp.parameters.forEach((param, idx) => {
        const paramId = randomUUID();
        db.run(
          `INSERT INTO test_parameters (
            id, group_id, code, section_heading, name, unit, input_type, options_json,
            formula, method, sort_order, created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            paramId,
            groupId,
            param.code,
            param.sectionHeading,
            param.name,
            param.unit,
            param.inputType,
            JSON.stringify(param.options ?? []),
            param.formula ?? '',
            param.method ?? '',
            idx + 1,
            now,
            now,
          ],
        );

        for (const rng of param.ranges) {
          db.run(
            `INSERT INTO parameter_reference_ranges (
              id, parameter_id, gender, age_min_days, age_max_days, low, high, display_text,
              created_at, updated_at, sync_dirty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
            [
              randomUUID(),
              paramId,
              rng.gender,
              rng.ageMinDays,
              rng.ageMaxDays,
              rng.low ?? null,
              rng.high ?? null,
              rng.displayText,
              now,
              now,
            ],
          );
        }
      });
    }

    const existingPkgCodes = new Set(queryAll<{ code: string }>('SELECT code FROM test_packages').map((p) => p.code));
    for (const pkg of SEED_TEST_PACKAGES) {
      if (existingPkgCodes.has(pkg.code)) continue;
      addedPackages += 1;
      const pkgId = randomUUID();
      db.run(
        `INSERT INTO test_packages (
          id, code, name, description, mrp, partner_price, active, created_at, updated_at, sync_dirty
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 0)`,
        [pkgId, pkg.code, pkg.name, pkg.description, pkg.mrp, pkg.partnerPrice, now, now],
      );
      for (const code of pkg.groupCodes) {
        const gid = groupIdByCode.get(code);
        if (gid) {
          db.run(
            `INSERT INTO package_items (id, package_id, group_id, created_at, updated_at, sync_dirty)
             VALUES (?, ?, ?, ?, ?, 0)`,
            [randomUUID(), pkgId, gid, now, now],
          );
        }
      }
    }

    const existingCats = new Set(
      queryAll<{ name: string }>('SELECT name FROM test_categories WHERE deleted_at IS NULL').map((c) => c.name),
    );
    const distinctCats = queryAll<{ category: string }>(
      "SELECT DISTINCT category FROM test_groups WHERE category != '' AND deleted_at IS NULL",
    );
    for (const c of distinctCats) {
      if (!existingCats.has(c.category)) {
        db.run(
          'INSERT INTO test_categories (id, name, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, 0)',
          [randomUUID(), c.category, now, now],
        );
        existingCats.add(c.category);
      }
    }

    db.run('COMMIT');
    const totalRow = queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM test_groups WHERE deleted_at IS NULL');
    return { addedGroups, addedPackages, totalGroups: Number(totalRow?.cnt ?? groupIdByCode.size) };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}
