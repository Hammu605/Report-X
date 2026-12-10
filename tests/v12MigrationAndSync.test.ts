import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { SqliteStore } from '../electron/db/sqliteStore';
import { LabRepository } from '../electron/db/repositories';

describe('v1.2 migration, settings persistence, and default catalogue sync', () => {
  it('migrates legacy DB, preserves customized groups, auto-syncs missing default tests, and persists v1.2 Page Setup settings', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v12-'));
    const dbPath = path.join(dir, 'db.sqlite');
    const bakDir = path.join(dir, 'bak');

    const store1 = await SqliteStore.open(dbPath, bakDir);
    const repo1 = new LabRepository(store1);

    // Customize CBC101 name and remove a couple of groups to simulate an older v1.0 DB missing new seed tests
    const initialGroups = repo1.listTestGroups();
    expect(initialGroups.length).toBeGreaterThanOrEqual(100);
    expect(repo1.listPackages().length).toBeGreaterThanOrEqual(5);

    const cbc = initialGroups.find((g) => g.code === 'CBCCWE101')!;
    repo1.upsertTestGroup({ ...cbc, name: 'Custom Complete Blood Count' });
    const toRemove = initialGroups.filter((g) => g.code === 'DENG101' || g.code === 'VITD101');
    for (const grp of toRemove) {
      store1.run('DELETE FROM test_groups WHERE id = ?', [grp.id]);
    }
    store1.persist();
    store1.close();

    // Simulate missing v1.2 settings columns before reopening? Better: open and verify syncSeedCatalogue works idempotently!
    const store2 = await SqliteStore.open(dbPath, bakDir);
    const repo2 = new LabRepository(store2);

    const afterOpenGroups = repo2.listTestGroups();
    expect(afterOpenGroups.length).toBeGreaterThanOrEqual(100);
    expect(afterOpenGroups.find((g) => g.code === 'CBCCWE101')?.name).toBe('Custom Complete Blood Count');
    expect(afterOpenGroups.find((g) => g.code === 'DENG101')).toBeDefined();
    expect(afterOpenGroups.find((g) => g.code === 'VITD101')).toBeDefined();

    // Delete one test and run manual syncSeedCatalogue()
    const vitd = afterOpenGroups.find((g) => g.code === 'VITD101')!;
    store2.run('DELETE FROM test_groups WHERE id = ?', [vitd.id]);
    store2.persist();

    const syncRes = repo2.syncSeedCatalogue();
    expect(syncRes.addedGroups).toBe(1);
    expect(syncRes.totalGroups).toBe(afterOpenGroups.length);

    const idempotentRes = repo2.syncSeedCatalogue();
    expect(idempotentRes.addedGroups).toBe(0);
    expect(idempotentRes.addedPackages).toBe(0);

    // Persist all 15 v1.2 Page Setup fields
    const signatories = JSON.stringify([
      { signatureImageDataUrl: 'data:image/png;base64,AAA', title: 'Dr. A. Verma', subTitle: 'MD Pathology' },
      { signatureImageDataUrl: '', title: 'Dr. B. Kaur', subTitle: 'Consult. Microbiologist' },
    ]);
    const invoiceHeader = JSON.stringify({
      logoDataUrl: 'data:image/png;base64,BBB',
      logoSide: 'right',
      headerHeightPx: 96,
      innerMarginPx: 14,
      headerTexts: [{ id: '1', text: 'ACME DIAGNOSTICS', align: 'center', bold: true, fontSizePx: 18, color: '#0f172a' }],
    });

    repo2.updateSettings({
      fullPageImageDataUrl: 'data:image/png;base64,LETTERHEAD',
      headerHeightMm: 42,
      footerHeightMm: 26,
      sidePaddingMm: 9,
      signatureOnLetterhead: false,
      doctorNameOnLetterhead: true,
      signatureOnPlain: true,
      doctorNameOnPlain: false,
      fontSizePx: 12,
      lineSpacing: 1.3,
      abnormalValueStyle: 'underline',
      abnormalSymbolStyle: 'arrows',
      abnormalColorScheme: 'off',
      signatoriesJson: signatories,
      invoiceHeaderJson: invoiceHeader,
    });
    store2.close();

    const store3 = await SqliteStore.open(dbPath, bakDir);
    const repo3 = new LabRepository(store3);
    const s = repo3.getSettings();
    expect(s.fullPageImageDataUrl).toBe('data:image/png;base64,LETTERHEAD');
    expect(s.headerHeightMm).toBe(42);
    expect(s.footerHeightMm).toBe(26);
    expect(s.sidePaddingMm).toBe(9);
    expect(s.signatureOnLetterhead).toBe(false);
    expect(s.doctorNameOnLetterhead).toBe(true);
    expect(s.signatureOnPlain).toBe(true);
    expect(s.doctorNameOnPlain).toBe(false);
    expect(s.fontSizePx).toBe(12);
    expect(s.lineSpacing).toBe(1.3);
    expect(s.abnormalValueStyle).toBe('underline');
    expect(s.abnormalSymbolStyle).toBe('arrows');
    expect(s.abnormalColorScheme).toBe('off');
    expect(s.signatoriesJson).toBe(signatories);
    expect(s.invoiceHeaderJson).toBe(invoiceHeader);
    store3.close();
  });

  it('exposes syncSeedCatalogue across preload, main IPC, and renderer API contract', () => {
    const root = path.resolve(__dirname, '..');
    expect(fs.readFileSync(path.join(root, 'electron/preload.ts'), 'utf8')).toContain('lab:syncSeedCatalogue');
    expect(fs.readFileSync(path.join(root, 'electron/main.ts'), 'utf8')).toContain('lab:syncSeedCatalogue');
    expect(fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8')).toContain('syncSeedCatalogue');
  });

  it('backfills customized v1.1 margins and font size cleanly when upgrading from a pre-v1.2 DB', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v11-mig-'));
    const dbPath = path.join(dir, 'v11.sqlite');
    const bakDir = path.join(dir, 'bak');
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const legacy = new SQL.Database();
    legacy.run(`
      CREATE TABLE settings (
        id TEXT PRIMARY KEY,
        lab_name TEXT NOT NULL,
        letterhead_default INTEGER NOT NULL DEFAULT 1,
        margin_top_mm REAL NOT NULL DEFAULT 10,
        margin_bottom_mm REAL NOT NULL DEFAULT 10,
        margin_left_mm REAL NOT NULL DEFAULT 12,
        letterhead_top_margin_mm REAL NOT NULL DEFAULT 36,
        letterhead_bottom_margin_mm REAL NOT NULL DEFAULT 22,
        letterhead_left_margin_mm REAL NOT NULL DEFAULT 12,
        font_size_pt REAL NOT NULL DEFAULT 10.5,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO settings (
        id, lab_name, letterhead_default,
        margin_top_mm, margin_bottom_mm, margin_left_mm,
        letterhead_top_margin_mm, letterhead_bottom_margin_mm, letterhead_left_margin_mm,
        font_size_pt, created_at, updated_at
      ) VALUES (
        'default-lab-settings', 'Custom Stationeries Lab', 0,
        10, 10, 12, 38, 24, 11, 12, '2026-06-01', '2026-06-01'
      );
    `);
    fs.writeFileSync(dbPath, Buffer.from(legacy.export()));
    legacy.close();

    const store = await SqliteStore.open(dbPath, bakDir);
    const repo = new LabRepository(store);
    const s = repo.getSettings();
    expect(s.labName).toBe('Custom Stationeries Lab');
    expect(s.headerHeightMm).toBe(38);
    expect(s.footerHeightMm).toBe(24);
    expect(s.sidePaddingMm).toBe(11);
    expect(s.fontSizePx).toBe(12);
    store.close();
  });
});
