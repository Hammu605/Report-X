import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { SEED_TEST_GROUPS, SEED_TEST_PACKAGES } from '../../src/shared/seedTests';

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function resolveSqlWasmPath(): string {
  try {
    return require.resolve('sql.js/dist/sql-wasm.wasm');
  } catch {
    return path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  }
}

async function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const wasmPath = resolveSqlWasmPath();
    sqlJsPromise = initSqlJs({
      locateFile: () => wasmPath,
    });
  }
  return sqlJsPromise;
}

const SCHEMA_SQL = `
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

export class SqliteStore {
  public db: Database;
  private sqlJs: SqlJsStatic;
  public readonly dbPath: string;
  public readonly backupDir: string;

  private constructor(sqlJs: SqlJsStatic, db: Database, dbPath: string, backupDir: string) {
    this.sqlJs = sqlJs;
    this.db = db;
    this.dbPath = dbPath;
    this.backupDir = backupDir;
  }

  static async open(dbPath: string, backupDir: string): Promise<SqliteStore> {
    const sqlJs = await getSqlJs();
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.mkdirSync(backupDir, { recursive: true });

    let db: Database;
    if (fs.existsSync(dbPath)) {
      const fileData = fs.readFileSync(dbPath);
      db = new sqlJs.Database(fileData);
    } else {
      db = new sqlJs.Database();
    }

    const store = new SqliteStore(sqlJs, db, dbPath, backupDir);
    store.initialize();
    return store;
  }

  private initialize(): void {
    this.db.run(SCHEMA_SQL);
    this.runMigrations();

    const now = new Date().toISOString();
    const settingsRow = this.queryOne<{ id: string }>('SELECT id FROM settings LIMIT 1');
    if (!settingsRow) {
      this.run(
        `INSERT INTO settings (
          id, lab_name, tagline, address, phones, email, website,
          doctor_name, doctor_qualification, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'default-lab-settings',
          'Report-X Diagnostic Laboratory',
          'Accurate Reports | Healthier Tomorrow',
          'Main Market Road, City Center',
          '+91 98765 43210',
          'reports@reportxlab.com',
          '',
          'Dr. Pathologist, MD',
          'Consultant Pathologist',
          now,
          now,
        ],
      );
    }

    this.ensureSeedCatalogueUpToDate(now);
    this.persist();
  }

  private getTableColumns(table: string): Set<string> {
    const rows = this.queryAll<{ name: string }>(`PRAGMA table_info(${table})`);
    return new Set(rows.map((r) => String(r.name)));
  }

  private ensureColumn(table: string, column: string, definition: string): boolean {
    const cols = this.getTableColumns(table);
    if (cols.has(column)) return false;
    this.db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    return true;
  }

  private runMigrations(): void {
    // v1.0.0 -> v1.1.0 settings columns
    this.ensureColumn('settings', 'tagline', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'address', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'phones', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'email', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'website', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'nabl_number', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'footer_text', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'logo_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'banner_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'watermark_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'watermark_enabled', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'watermark_opacity', 'REAL NOT NULL DEFAULT 0.07');
    this.ensureColumn('settings', 'doctor_name', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'doctor_qualification', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'signature_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'dual_signature_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'tech_name', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'tech_qualification', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'tech_signature_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'show_signature_default', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'letterhead_default', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'paper_size', "TEXT NOT NULL DEFAULT 'A4'");
    this.ensureColumn('settings', 'orientation', "TEXT NOT NULL DEFAULT 'portrait'");
    this.ensureColumn('settings', 'margin_top_mm', 'REAL NOT NULL DEFAULT 10');
    this.ensureColumn('settings', 'margin_bottom_mm', 'REAL NOT NULL DEFAULT 10');
    this.ensureColumn('settings', 'margin_left_mm', 'REAL NOT NULL DEFAULT 12');
    this.ensureColumn('settings', 'margin_right_mm', 'REAL NOT NULL DEFAULT 12');
    this.ensureColumn('settings', 'letterhead_top_margin_mm', 'REAL NOT NULL DEFAULT 36');
    this.ensureColumn('settings', 'letterhead_bottom_margin_mm', 'REAL NOT NULL DEFAULT 22');
    this.ensureColumn('settings', 'letterhead_left_margin_mm', 'REAL NOT NULL DEFAULT 12');
    this.ensureColumn('settings', 'letterhead_right_margin_mm', 'REAL NOT NULL DEFAULT 12');
    this.ensureColumn('settings', 'font_family', "TEXT NOT NULL DEFAULT 'Arial, Helvetica, sans-serif'");
    this.ensureColumn('settings', 'font_size_pt', 'REAL NOT NULL DEFAULT 10.5');
    this.ensureColumn('settings', 'row_density', "TEXT NOT NULL DEFAULT 'normal'");
    this.ensureColumn('settings', 'header_style', "TEXT NOT NULL DEFAULT 'classic_split'");
    this.ensureColumn('settings', 'accent_color', "TEXT NOT NULL DEFAULT '#1e4fc2'");
    this.ensureColumn('settings', 'show_qr_code', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'show_barcode', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'show_test_method', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'show_page_numbers', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'show_collected_reported_times', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'show_draft_watermark', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'receipt_format_default', "TEXT NOT NULL DEFAULT 'a5'");
    this.ensureColumn('settings', 'barcode_width_mm', 'REAL NOT NULL DEFAULT 50');
    this.ensureColumn('settings', 'barcode_height_mm', 'REAL NOT NULL DEFAULT 25');
    this.ensureColumn('settings', 'uid_prefix', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'next_uid', 'INTEGER NOT NULL DEFAULT 45001');
    this.ensureColumn('settings', 'invoice_prefix', "TEXT NOT NULL DEFAULT 'INV-'");
    this.ensureColumn('settings', 'next_invoice_no', 'INTEGER NOT NULL DEFAULT 1001');
    this.ensureColumn('settings', 'deleted_at', 'TEXT');
    this.ensureColumn('settings', 'sync_dirty', 'INTEGER NOT NULL DEFAULT 1');

    // v1.2.0 Reportify Pro Page Setup columns
    this.ensureColumn('settings', 'full_page_image_data_url', "TEXT NOT NULL DEFAULT ''");
    const addedHeaderHeight = this.ensureColumn('settings', 'header_height_mm', 'REAL NOT NULL DEFAULT 10');
    const addedFooterHeight = this.ensureColumn('settings', 'footer_height_mm', 'REAL NOT NULL DEFAULT 10');
    const addedSidePadding = this.ensureColumn('settings', 'side_padding_mm', 'REAL NOT NULL DEFAULT 5');
    this.ensureColumn('settings', 'signature_on_letterhead', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'doctor_name_on_letterhead', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'signature_on_plain', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'doctor_name_on_plain', 'INTEGER NOT NULL DEFAULT 1');
    const addedFontPx = this.ensureColumn('settings', 'font_size_px', 'INTEGER NOT NULL DEFAULT 10');
    this.ensureColumn('settings', 'line_spacing', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'abnormal_value_style', "TEXT NOT NULL DEFAULT 'bold'");
    this.ensureColumn('settings', 'abnormal_symbol_style', "TEXT NOT NULL DEFAULT 'letters'");
    this.ensureColumn('settings', 'abnormal_color_scheme', "TEXT NOT NULL DEFAULT 'red-blue'");
    this.ensureColumn('settings', 'signatories_json', "TEXT NOT NULL DEFAULT '[]'");
    this.ensureColumn('settings', 'invoice_header_json', "TEXT NOT NULL DEFAULT '{}'");

    // Preserve customized v1.1 margins & font size when upgrading an older settings row
    if (addedHeaderHeight && addedFooterHeight && addedSidePadding) {
      this.db.run(
        `UPDATE settings SET
          header_height_mm = CASE WHEN letterhead_default = 0 THEN letterhead_top_margin_mm ELSE margin_top_mm END,
          footer_height_mm = CASE WHEN letterhead_default = 0 THEN letterhead_bottom_margin_mm ELSE margin_bottom_mm END,
          side_padding_mm = CASE
            WHEN letterhead_default = 0 THEN letterhead_left_margin_mm
            WHEN margin_left_mm != 12 THEN margin_left_mm
            ELSE 5
          END`,
      );
    }
    if (addedFontPx) {
      this.db.run(
        `UPDATE settings SET font_size_px = MAX(8, MIN(13, CAST(ROUND(font_size_pt) AS INTEGER))) WHERE font_size_pt != 10.5`,
      );
    }

    // v1.3.0 Custom Watermark Studio columns
    const addedWmMode = this.ensureColumn('settings', 'watermark_mode', "TEXT NOT NULL DEFAULT 'off'");
    this.ensureColumn('settings', 'watermark_text', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'watermark_font_family', "TEXT NOT NULL DEFAULT 'Arial, Helvetica, sans-serif'");
    this.ensureColumn('settings', 'watermark_font_size_px', 'INTEGER NOT NULL DEFAULT 48');
    this.ensureColumn('settings', 'watermark_font_weight', "TEXT NOT NULL DEFAULT 'bold'");
    this.ensureColumn('settings', 'watermark_color', "TEXT NOT NULL DEFAULT '#64748b'");
    this.ensureColumn('settings', 'watermark_angle_deg', 'INTEGER NOT NULL DEFAULT -32');

    if (addedWmMode) {
      this.db.run(
        `UPDATE settings SET
          watermark_mode = CASE WHEN watermark_enabled = 1 AND watermark_data_url != '' THEN 'image' ELSE 'off' END,
          watermark_enabled = CASE WHEN watermark_enabled = 1 AND watermark_data_url != '' THEN 1 ELSE 0 END`,
      );
    }

    // v1.4.0 Tax/GST, Plain Text Reports, Name on Report, and Per-test Page Break columns
    this.ensureColumn('settings', 'tax_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'tax_mode', "TEXT NOT NULL DEFAULT 'exempt'");
    this.ensureColumn('settings', 'gst_percent', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'gstin', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'state_name', "TEXT NOT NULL DEFAULT ''");

    // v1.7 QR Scanner display preferences
    this.ensureColumn('settings', 'qr_include_header', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_signature', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_tech_signature', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_watermark', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'qr_show_barcode', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_patient_qr', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_times', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'qr_show_test_method', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('settings', 'qr_show_footer', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'footer_right_text', "TEXT NOT NULL DEFAULT ''");

    // v1.7.2 Per-lab bill payment QR & bank transfer details
    this.ensureColumn('settings', 'payment_upi_id', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'payment_upi_name', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'bank_name', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'bank_account_holder', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'bank_account_number', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'bank_ifsc', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('settings', 'bank_branch', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn(
      'settings',
      'accepted_payment_methods',
      "TEXT NOT NULL DEFAULT 'Cash, UPI (GPay / PhonePe / Paytm), Card, Net Banking / NEFT / IMPS, Cheque'",
    );

    // test_categories & test_groups
    this.ensureColumn('test_categories', 'sort_order', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('test_groups', 'default_remarks', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('test_groups', 'name_on_report', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('test_groups', 'report_type', "TEXT NOT NULL DEFAULT 'PARAMETERS'");
    this.ensureColumn('test_groups', 'default_plain_text', "TEXT NOT NULL DEFAULT ''");

    // visits home collection, tax, and v1.5 QR report_token + recent_history/sync_state
    this.ensureColumn('visits', 'is_home_collection', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('visits', 'collection_slot', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visits', 'collection_address', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visits', 'tax_mode', "TEXT NOT NULL DEFAULT 'exempt'");
    this.ensureColumn('visits', 'tax_percent', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('visits', 'tax_amount', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('visits', 'report_token', "TEXT NOT NULL DEFAULT ''");

    const missingTokens = this.queryAll<{ id: string }>("SELECT id FROM visits WHERE report_token = '' OR report_token IS NULL");
    if (missingTokens.length > 0) {
      const now = new Date().toISOString();
      this.transaction(() => {
        for (const row of missingTokens) {
          this.db.run('UPDATE visits SET report_token = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
            randomBytes(18).toString('base64url'),
            now,
            row.id,
          ]);
        }
      });
    }

    // visit_tests approval, collector tracking, Plain Text, and startOnNewPage
    const addedApproved = this.ensureColumn('visit_tests', 'approved', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('visit_tests', 'approved_at', 'TEXT');
    this.ensureColumn('visit_tests', 'approved_by', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visit_tests', 'collected_by', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visit_tests', 'default_method', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visit_tests', 'name_on_report', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visit_tests', 'report_type', "TEXT NOT NULL DEFAULT 'PARAMETERS'");
    this.ensureColumn('visit_tests', 'plain_text_content', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('visit_tests', 'start_on_new_page', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('visit_tests', 'sort_order', 'INTEGER NOT NULL DEFAULT 0');

    // v1.8.0 Reportify Pro full parity columns
    this.ensureColumn('settings', 'print_layout_default', "TEXT NOT NULL DEFAULT 'separate'");
    this.ensureColumn('settings', 'show_department_header', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('settings', 'share_templates_json', "TEXT NOT NULL DEFAULT '{}'");
    this.ensureColumn('settings', 'barcode_sheet_json', "TEXT NOT NULL DEFAULT '{}'");

    this.ensureColumn('referers', 'referer_type', "TEXT NOT NULL DEFAULT 'Doctor'");
    this.ensureColumn('referers', 'email', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('referers', 'address', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('referers', 'show_name_in_report', 'INTEGER NOT NULL DEFAULT 1');
    this.ensureColumn('referers', 'partner_price_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('referers', 'partner_discount_percent', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('referers', 'letterhead_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('referers', 'letterhead_data_url', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('referers', 'letterhead_files_json', "TEXT NOT NULL DEFAULT '[]'");
    this.ensureColumn('referers', 'letterhead_header_cm', 'REAL NOT NULL DEFAULT 4.0');
    this.ensureColumn('referers', 'letterhead_footer_cm', 'REAL NOT NULL DEFAULT 2.5');
    this.ensureColumn('referers', 'partner_booking_enabled', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('referers', 'partner_login_enabled', 'INTEGER NOT NULL DEFAULT 0');

    if (addedApproved) {
      this.db.run(
        "UPDATE visit_tests SET approved = 1, approved_at = COALESCE(completed_at, updated_at), approved_by = 'Admin' WHERE status = 'completed'",
      );
    }
  }

  syncSeedCatalogue(): { addedGroups: number; addedPackages: number; totalGroups: number } {
    const result = this.ensureSeedCatalogueUpToDate(new Date().toISOString());
    this.persist();
    return result;
  }

  private ensureSeedCatalogueUpToDate(now: string): { addedGroups: number; addedPackages: number; totalGroups: number } {
    const existingRows = this.queryAll<{ id: string; code: string }>('SELECT id, code FROM test_groups');
    const groupIdByCode = new Map<string, string>(existingRows.map((r) => [r.code, r.id]));
    let addedGroups = 0;
    let addedPackages = 0;

    this.db.run('BEGIN TRANSACTION');
    try {
      for (const grp of SEED_TEST_GROUPS) {
        if (groupIdByCode.has(grp.code)) continue;
        addedGroups += 1;
        const groupId = randomUUID();
        groupIdByCode.set(grp.code, groupId);
        this.run(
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
          this.run(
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
            this.run(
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

      const existingPkgRows = this.queryAll<{ code: string }>('SELECT code FROM test_packages');
      const existingPkgCodes = new Set(existingPkgRows.map((p) => p.code));
      for (const pkg of SEED_TEST_PACKAGES) {
        if (existingPkgCodes.has(pkg.code)) continue;
        addedPackages += 1;
        const pkgId = randomUUID();
        this.run(
          `INSERT INTO test_packages (
            id, code, name, description, mrp, partner_price, active, created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 0)`,
          [pkgId, pkg.code, pkg.name, pkg.description, pkg.mrp, pkg.partnerPrice, now, now],
        );
        for (const code of pkg.groupCodes) {
          const gid = groupIdByCode.get(code);
          if (gid) {
            this.run(
              `INSERT INTO package_items (id, package_id, group_id, created_at, updated_at, sync_dirty)
               VALUES (?, ?, ?, ?, ?, 0)`,
              [randomUUID(), pkgId, gid, now, now],
            );
          }
        }
      }

      // Seed test_categories from distinct group categories
      const existingCats = new Set(
        this.queryAll<{ name: string }>('SELECT name FROM test_categories WHERE deleted_at IS NULL').map((c) => c.name),
      );
      const distinctCats = this.queryAll<{ category: string }>(
        "SELECT DISTINCT category FROM test_groups WHERE category != '' AND deleted_at IS NULL",
      );
      for (const c of distinctCats) {
        if (!existingCats.has(c.category)) {
          this.run(
            'INSERT INTO test_categories (id, name, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, 0)',
            [randomUUID(), c.category, now, now],
          );
          existingCats.add(c.category);
        }
      }

      this.db.run('COMMIT');
      const totalRow = this.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM test_groups WHERE deleted_at IS NULL');
      return { addedGroups, addedPackages, totalGroups: Number(totalRow?.cnt ?? groupIdByCode.size) };
    } catch (err) {
      this.db.run('ROLLBACK');
      throw err;
    }
  }

  run(sql: string, params: SqlValue[] = []): void {
    this.db.run(sql, params);
  }

  queryAll<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql, params);
    const rows: T[] = [];
    try {
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  queryOne<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  transaction<T>(fn: () => T): T {
    this.db.run('BEGIN TRANSACTION');
    try {
      const result = fn();
      this.db.run('COMMIT');
      this.persist();
      return result;
    } catch (err) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  persist(): void {
    const data = Buffer.from(this.db.export());
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, this.dbPath);
  }

  createDailyBackupIfNeeded(): string | null {
    const day = new Date().toISOString().slice(0, 10);
    const target = path.join(this.backupDir, `report-x-${day}.db`);
    if (fs.existsSync(target)) {
      return target;
    }
    const data = Buffer.from(this.db.export());
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, target);

    const files = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.startsWith('report-x-') && f.endsWith('.db'))
      .sort();
    while (files.length > 14) {
      const oldest = files.shift();
      if (oldest) {
        fs.unlinkSync(path.join(this.backupDir, oldest));
      }
    }
    return target;
  }

  exportBuffer(): Uint8Array {
    return this.db.export();
  }

  createPreRestoreBackup(): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safetyPath = path.join(this.backupDir, `pre-restore-${stamp}.db`);
    fs.writeFileSync(safetyPath, Buffer.from(this.db.export()));
    return safetyPath;
  }

  importBuffer(buf: Uint8Array): void {
    this.createPreRestoreBackup();

    const nextDb = new this.sqlJs.Database(buf);
    const check = nextDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='visits'");
    const valid = check.step();
    check.free();
    if (!valid) {
      nextDb.close();
      throw new Error('Invalid Report-X database backup file.');
    }
    this.db.close();
    this.db = nextDb;
    this.db.run(SCHEMA_SQL);
    this.runMigrations();
    this.ensureSeedCatalogueUpToDate(new Date().toISOString());
    this.persist();
  }

  close(): void {
    this.db.close();
  }
}
