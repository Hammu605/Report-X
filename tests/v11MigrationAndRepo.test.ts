import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';

describe('v1.1 DB migration and repository upgrades', () => {
  it('migrates a v1.0.0 database non-destructively, backfills approved=1, and upserts missing seeds', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-mig-'));
    const dbPath = path.join(dir, 'v1.db');
    const bakDir = path.join(dir, 'bak');

    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const legacy = new SQL.Database();
    legacy.run(`
      CREATE TABLE settings (id TEXT PRIMARY KEY, lab_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      INSERT INTO settings VALUES ('default-lab-settings', 'Legacy Lab', '2026-01-01', '2026-01-01');
      CREATE TABLE test_groups (id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', mrp REAL NOT NULL DEFAULT 0, partner_price REAL NOT NULL DEFAULT 0, sample_type TEXT NOT NULL DEFAULT '', default_method TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, sync_dirty INTEGER NOT NULL DEFAULT 1);
      INSERT INTO test_groups (id, code, name, category, mrp, created_at, updated_at) VALUES ('g1', 'CBCCWE101', 'Custom CBC Name', 'Haematology', 400, '2026-01-01', '2026-01-01');
      CREATE TABLE patients (id TEXT PRIMARY KEY, uid TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', full_name TEXT NOT NULL, age REAL NOT NULL DEFAULT 0, age_unit TEXT NOT NULL DEFAULT 'Years', gender TEXT NOT NULL DEFAULT 'Male', mobile TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', care_of TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, sync_dirty INTEGER NOT NULL DEFAULT 1);
      INSERT INTO patients (id, uid, full_name, age, created_at, updated_at) VALUES ('p1', '45001', 'Old Patient', 30, '2026-01-01', '2026-01-01');
      CREATE TABLE visits (id TEXT PRIMARY KEY, patient_id TEXT NOT NULL, invoice_no TEXT NOT NULL, snap_uid TEXT NOT NULL, snap_title TEXT NOT NULL DEFAULT '', snap_full_name TEXT NOT NULL, snap_age REAL NOT NULL DEFAULT 0, snap_age_unit TEXT NOT NULL DEFAULT 'Years', snap_gender TEXT NOT NULL DEFAULT 'Male', snap_mobile TEXT NOT NULL DEFAULT '', snap_email TEXT NOT NULL DEFAULT '', snap_address TEXT NOT NULL DEFAULT '', snap_care_of TEXT NOT NULL DEFAULT '', referer_id TEXT, referer_name TEXT NOT NULL DEFAULT 'SELF', doctor_name TEXT NOT NULL DEFAULT '', partner_price_applied INTEGER NOT NULL DEFAULT 0, subtotal REAL NOT NULL DEFAULT 0, discount REAL NOT NULL DEFAULT 0, total REAL NOT NULL DEFAULT 0, paid_amount REAL NOT NULL DEFAULT 0, visit_date TEXT NOT NULL, print_mode TEXT NOT NULL DEFAULT 'separate', status TEXT NOT NULL DEFAULT 'completed', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, sync_dirty INTEGER NOT NULL DEFAULT 1);
      INSERT INTO visits (id, patient_id, invoice_no, snap_uid, snap_full_name, visit_date, status, created_at, updated_at) VALUES ('v1', 'p1', 'INV-1', '45001', 'Old Patient', '2026-01-01T10:00:00', 'completed', '2026-01-01', '2026-01-01');
      CREATE TABLE visit_tests (id TEXT PRIMARY KEY, visit_id TEXT NOT NULL, group_id TEXT NOT NULL, billing_item_id TEXT NOT NULL, group_code TEXT NOT NULL, group_name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', sample_type TEXT NOT NULL DEFAULT '', mrp REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', sample_collected INTEGER NOT NULL DEFAULT 0, sample_collected_at TEXT, completed_at TEXT, remarks TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, sync_dirty INTEGER NOT NULL DEFAULT 1);
      INSERT INTO visit_tests (id, visit_id, group_id, billing_item_id, group_code, group_name, status, created_at, updated_at) VALUES ('vt1', 'v1', 'g1', 'b1', 'CBCCWE101', 'Custom CBC Name', 'completed', '2026-01-01', '2026-01-01');
    `);
    fs.writeFileSync(dbPath, Buffer.from(legacy.export()));
    legacy.close();

    const store = await SqliteStore.open(dbPath, bakDir);
    const repo = new LabRepository(store);

    expect(repo.getSettings().labName).toBe('Legacy Lab');
    const detail = repo.getPatientDetail('v1');
    expect(detail.visitTests[0].approved).toBe(true);

    const groups = repo.listTestGroups();
    expect(groups.length).toBeGreaterThanOrEqual(36);
    expect(groups.filter((g) => g.code === 'CBCCWE101').length).toBe(1);
    expect(groups.find((g) => g.code === 'CBCCWE101')?.name).toBe('Custom CBC Name');
    store.close();
  });

  it('enforces approval lock, selective Approve All, demographic edit range recalculation, and cascading delete', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-v11-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const groups = repo.listTestGroups();
    const cbc = groups.find((g) => g.code === 'CBCCWE101')!;
    const fbs = groups.find((g) => g.code === 'FBS101')!;

    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Aarav', age: 25, ageUnit: 'Years', gender: 'Male', mobile: '9123456789' },
      items: [
        { kind: 'group', id: cbc.id, itemDiscount: 0 },
        { kind: 'group', id: fbs.id, itemDiscount: 0 },
      ],
      visitDiscount: 0,
      payments: [{ amount: 430, mode: 'UPI' }],
      partnerPriceApplied: false,
    });

    const vtFbs = visit.visitTests.find((t) => t.groupCode === 'FBS101')!;
    const vtCbc = visit.visitTests.find((t) => t.groupCode === 'CBCCWE101')!;

    // Update patient age to 5 Days before approval -> Hb range shifts to neonate (14.0 - 24.0)
    const edited = repo.updateVisitDetails(visit.id, { age: 5, ageUnit: 'Days', gender: 'Male' });
    const hbRes = edited.visitTests.find((t) => t.id === vtCbc.id)!.results.find((r) => r.parameterCode === 'HB')!;
    expect(hbRes.refHigh).toBe(24);

    // Fill FBS, keep CBC pending, then Approve All -> only FBS approved, CBC stays pending
    repo.saveVisitResults(visit.id, [{ visitTestId: vtFbs.id, results: [{ resultId: vtFbs.results[0].id, value: '92' }] }], false);
    const approvedVisit = repo.approveVisitTests(visit.id);
    expect(approvedVisit.visitTests.find((t) => t.id === vtFbs.id)?.approved).toBe(true);
    expect(approvedVisit.visitTests.find((t) => t.id === vtCbc.id)?.approved).toBe(false);

    // Locked while approved
    expect(() =>
      repo.saveVisitResults(visit.id, [{ visitTestId: vtFbs.id, results: [{ resultId: vtFbs.results[0].id, value: '180' }] }], false),
    ).toThrow();

    // Unapprove allows edit
    repo.unapproveVisitTest(visit.id, vtFbs.id);
    const afterEdit = repo.saveVisitResults(visit.id, [{ visitTestId: vtFbs.id, results: [{ resultId: vtFbs.results[0].id, value: '180' }] }], false);
    expect(afterEdit.visitTests.find((t) => t.id === vtFbs.id)?.results[0].flag).toBe('high');

    // Audit log recorded actions
    expect(repo.listAuditLogs().length).toBeGreaterThanOrEqual(4);

    // QC log & Westgard
    const ctrl = repo.upsertQcControl({
      testName: 'Glucose',
      parameterName: 'FBS',
      controlLevel: 'Normal',
      lotNumber: 'L1',
      unit: 'mg/dL',
      targetMean: 100,
      sd: 5,
    });
    const entry = repo.recordQcEntry({ controlId: ctrl.id, measuredValue: 116, note: 'Out of 3SD' });
    expect(entry.status).toBe('reject_3s');

    // Cascading delete excludes visit & payments from Dashboard & Analytics
    repo.deleteVisit(visit.id);
    expect(repo.getAnalytics('all').totalCollected).toBe(0);
    expect(repo.getDashboardStats('today').patientsCount).toBe(0);
    store.close();
  });
});
