import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { SCHEMA_SQL, seedCatalogueInDb, seedDefaultLabSettings } from './schema';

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
    seedDefaultLabSettings(this.db, now);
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
    this.ensureColumn('settings', 'letterhead_templates_json', "TEXT NOT NULL DEFAULT '[]'");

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

    // v1.9.0 Reportify Pro Test Group Studio & Parameter Editor columns
    this.ensureColumn('test_parameters', 'formula_decimals', 'INTEGER');
    this.ensureColumn('test_parameters', 'is_section_label', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('test_parameters', 'interpretation_html', "TEXT NOT NULL DEFAULT ''");
    this.ensureColumn('test_results', 'formula_decimals', 'INTEGER');
    this.ensureColumn('test_results', 'is_section_label', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('test_results', 'interpretation_html', "TEXT NOT NULL DEFAULT ''");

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
    return seedCatalogueInDb(
      this.db,
      <T>(sql: string) => this.queryAll<T>(sql),
      <T>(sql: string) => this.queryOne<T>(sql),
      now,
    );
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
