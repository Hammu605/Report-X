import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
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
  logo_data_url TEXT NOT NULL DEFAULT '',
  watermark_data_url TEXT NOT NULL DEFAULT '',
  watermark_enabled INTEGER NOT NULL DEFAULT 1,
  doctor_name TEXT NOT NULL DEFAULT '',
  doctor_qualification TEXT NOT NULL DEFAULT '',
  signature_data_url TEXT NOT NULL DEFAULT '',
  show_signature_default INTEGER NOT NULL DEFAULT 1,
  letterhead_default INTEGER NOT NULL DEFAULT 1,
  letterhead_top_margin_mm REAL NOT NULL DEFAULT 36,
  letterhead_bottom_margin_mm REAL NOT NULL DEFAULT 22,
  receipt_format_default TEXT NOT NULL DEFAULT 'a5',
  barcode_width_mm REAL NOT NULL DEFAULT 50,
  barcode_height_mm REAL NOT NULL DEFAULT 25,
  uid_prefix TEXT NOT NULL DEFAULT '',
  next_uid INTEGER NOT NULL DEFAULT 45001,
  invoice_prefix TEXT NOT NULL DEFAULT 'INV-',
  next_invoice_no INTEGER NOT NULL DEFAULT 1001,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS referers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  clinic TEXT NOT NULL DEFAULT '',
  commission_percent REAL NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  sync_dirty INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS test_groups (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  mrp REAL NOT NULL DEFAULT 0,
  partner_price REAL NOT NULL DEFAULT 0,
  sample_type TEXT NOT NULL DEFAULT '',
  default_method TEXT NOT NULL DEFAULT '',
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
  subtotal REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  paid_amount REAL NOT NULL DEFAULT 0,
  visit_date TEXT NOT NULL,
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
  category TEXT NOT NULL DEFAULT '',
  sample_type TEXT NOT NULL DEFAULT '',
  mrp REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  sample_collected INTEGER NOT NULL DEFAULT 0,
  sample_collected_at TEXT,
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

CREATE INDEX IF NOT EXISTS idx_patients_mobile ON patients(mobile);
CREATE INDEX IF NOT EXISTS idx_patients_uid ON patients(uid);
CREATE INDEX IF NOT EXISTS idx_visits_date ON visits(visit_date);
CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);
CREATE INDEX IF NOT EXISTS idx_visit_tests_visit ON visit_tests(visit_id);
CREATE INDEX IF NOT EXISTS idx_test_results_vt ON test_results(visit_test_id);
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

    const groupCount = this.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM test_groups');
    if ((groupCount?.cnt ?? 0) === 0) {
      this.seedCatalogue(now);
    }

    this.persist();
  }

  private seedCatalogue(now: string): void {
    const groupIdByCode = new Map<string, string>();
    this.db.run('BEGIN TRANSACTION');
    try {
      for (const grp of SEED_TEST_GROUPS) {
        const groupId = randomUUID();
        groupIdByCode.set(grp.code, groupId);
        this.run(
          `INSERT INTO test_groups (
            id, code, name, category, mrp, partner_price, sample_type, default_method, active,
            created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0)`,
          [groupId, grp.code, grp.name, grp.category, grp.mrp, grp.partnerPrice, grp.sampleType, grp.defaultMethod, now, now],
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

      for (const pkg of SEED_TEST_PACKAGES) {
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

      this.db.run('COMMIT');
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

    // Keep last 14 daily backups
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
    // Safety backup before overwriting active database
    this.createPreRestoreBackup();

    const nextDb = new this.sqlJs.Database(buf);
    // Validate required tables exist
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
    this.persist();
  }

  close(): void {
    this.db.close();
  }
}
