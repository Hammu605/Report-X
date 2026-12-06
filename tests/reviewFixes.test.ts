import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { validateTestGroupInput } from '../src/lib/catalogueValidation';
import { DEFAULT_MARK_ALL_COMPLETE } from '../src/lib/clinicalHelpers';
import { toLocalDateTimeInputValue } from '../src/lib/format';
import { buildReceiptPrintHtml, buildReportPrintHtml } from '../src/shared/printTemplates';
import { writeTempHtmlFile } from '../electron/tempPrintFile';

describe('Final Review RED→GREEN regressions', () => {
  it('Critical #1: defaults markAllComplete to false and leaves untouched sibling tests pending', async () => {
    expect(DEFAULT_MARK_ALL_COMPLETE).toBe(false);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-crit1-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const groups = repo.listTestGroups();
    const fbs = groups.find((g) => g.code === 'FBS101')!;
    const ppbs = groups.find((g) => g.code === 'PPBS101')!;

    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Ramesh', age: 40, ageUnit: 'Years', gender: 'Male', mobile: '9000011111' },
      items: [
        { kind: 'group', id: fbs.id, itemDiscount: 0 },
        { kind: 'group', id: ppbs.id, itemDiscount: 0 },
      ],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });

    const vtFbs = visit.visitTests.find((t) => t.groupCode === 'FBS101')!;
    const saved = repo.saveVisitResults(
      visit.id,
      [{ visitTestId: vtFbs.id, results: [{ resultId: vtFbs.results[0].id, value: '95' }] }],
      DEFAULT_MARK_ALL_COMPLETE,
    );

    expect(saved.visitTests.find((t) => t.groupCode === 'FBS101')?.status).toBe('completed');
    expect(saved.visitTests.find((t) => t.groupCode === 'PPBS101')?.status).toBe('pending');
    store.close();
  });

  it('Critical #2: writes large (>2.5MB) print HTML to a temp file instead of data: URL', () => {
    const bigHtml = `<html><body>${'A'.repeat(2_600_000)}</body></html>`;
    const filePath = writeTempHtmlFile(bigHtml);
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.statSync(filePath).size).toBeGreaterThan(2_500_000);
    fs.unlinkSync(filePath);
  });

  it('Important #1: applies configured Without Letterhead margins on @page for multi-page stationery', () => {
    const html = buildReportPrintHtml(
      {
        id: 'v1',
        invoiceNo: 'INV-1',
        visitDate: '2026-12-06T10:00:00',
        patientSnapshot: { uid: '45001', title: 'Mr.', fullName: 'Test', age: 30, ageUnit: 'Years', gender: 'Male' },
        visitTests: [
          { id: 't1', groupName: 'CBC', status: 'completed', results: [] },
        ],
      } as any,
      {
        labName: 'Test Lab',
        letterheadTopMarginMm: 42,
        letterheadBottomMarginMm: 26,
      } as any,
      { letterhead: false, showSignature: false, layout: 'back_to_back' },
    );
    expect(html).toContain('margin: 42mm 12mm 26mm 12mm');
  });

  it('Important #2: rejects NaN numeric bounds in validateTestGroupInput', () => {
    const err = validateTestGroupInput({
      code: 'T1',
      name: 'Test',
      parameters: [
        {
          code: 'P1',
          name: 'Param 1',
          ranges: [{ ageMinDays: 0, ageMaxDays: 28, low: Number.NaN, high: 10 }],
        },
      ],
    });
    expect(err).not.toBeNull();
  });

  it('Important #3: creates pre-restore safety backup on same-day JSON restore and rejects empty settings', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-imp3-'));
    const backupDir = path.join(dir, 'bak');
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), backupDir);
    store.createDailyBackupIfNeeded();
    const repo = new LabRepository(store);
    const bundle = repo.exportJsonBackup();

    expect(() =>
      repo.restoreJsonBackup({ ...bundle, tables: { ...bundle.tables, settings: [] } }),
    ).toThrow();

    repo.restoreJsonBackup(bundle);
    const preRestoreFiles = fs.readdirSync(backupDir).filter((f) => f.startsWith('pre-restore-'));
    expect(preRestoreFiles.length).toBeGreaterThanOrEqual(1);
    store.close();
  });

  it('Important #4: shows Item Discounts on receipt and prevents refund exceeding paidAmount', async () => {
    const html = buildReceiptPrintHtml(
      {
        id: 'v1',
        invoiceNo: 'INV-5',
        visitDate: '2026-12-06T10:00:00',
        patientSnapshot: { uid: '45005', title: 'Mr.', fullName: 'A', age: 20, ageUnit: 'Years', gender: 'Male' },
        subtotal: 500,
        discount: 20,
        total: 430,
        paidAmount: 430,
        balance: 0,
        billingItems: [{ id: 'b1', name: 'CBC', code: 'CBC', unitPrice: 500, itemDiscount: 50, netAmount: 450 }],
        payments: [],
        visitTests: [],
      } as any,
      { labName: 'Lab' } as any,
      'a5',
    );
    expect(html).toContain('Item Discounts');
    expect(html).toContain('50.00');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-imp4-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const fbs = repo.listTestGroups().find((g) => g.code === 'FBS101')!;
    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'B', age: 25, ageUnit: 'Years', gender: 'Male', mobile: '9999988888' },
      items: [{ kind: 'group', id: fbs.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [{ amount: 50, mode: 'Cash' }],
      partnerPriceApplied: false,
    });

    expect(() => repo.recordPayment(visit.id, { amount: 100, mode: 'Cash', isRefund: true })).toThrow();
    store.close();
  });

  it('Important #5: uses local datetime input formatting and keeps initial payment paid_at aligned with backdated visitDate', async () => {
    const sample = new Date(2026, 11, 6, 1, 15, 0); // 01:15 AM local
    expect(toLocalDateTimeInputValue(sample)).toBe('2026-12-06T01:15');

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-imp5-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const fbs = repo.listTestGroups().find((g) => g.code === 'FBS101')!;
    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Past', age: 30, ageUnit: 'Years', gender: 'Male', mobile: '9888877777' },
      items: [{ kind: 'group', id: fbs.id, itemDiscount: 0 }],
      visitDiscount: 0,
      visitDate: '2026-11-01T10:30:00',
      payments: [{ amount: 80, mode: 'Cash' }],
      partnerPriceApplied: false,
    });
    expect(visit.payments[0].paidAt).toBe('2026-11-01T10:30:00');
    store.close();
  });
});
