import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteStore } from '../electron/db/sqliteStore';

describe('SqliteStore lifecycle & atomic persistence', () => {
  it('initializes Firestore-ready tables, seeds >= 18 Indian lab tests, and saves atomically', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-db-'));
    const dbPath = path.join(dir, 'report-x.db');
    const backupDir = path.join(dir, 'backups');

    const store = await SqliteStore.open(dbPath, backupDir);
    const tables = store.queryAll<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'");
    expect(tables.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        'settings', 'referers', 'test_groups', 'test_parameters',
        'parameter_reference_ranges', 'test_packages', 'package_items',
        'patients', 'visits', 'visit_billing_items', 'visit_tests',
        'test_results', 'payments',
      ]),
    );

    const groupCount = store.queryOne<{ cnt: number }>('SELECT COUNT(*) as cnt FROM test_groups');
    expect(groupCount?.cnt).toBeGreaterThanOrEqual(18);
    expect(fs.existsSync(dbPath)).toBe(true);
    expect(fs.existsSync(`${dbPath}.tmp`)).toBe(false);

    const backupFile = store.createDailyBackupIfNeeded();
    expect(backupFile && fs.existsSync(backupFile)).toBe(true);
    store.close();
  });
});
