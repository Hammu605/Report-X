import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SqliteStore } from '../electron/db/sqliteStore';
import { LabRepository } from '../electron/db/repositories';

describe('LabRepository core workflows', () => {
  it('supports multiple family patients sharing one mobile and snapshots demographics per visit', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-repo-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const groups = repo.listTestGroups();
    const cbc = groups.find((g) => g.code.startsWith('CBC'))!;

    const v1 = repo.registerVisit({
      patient: { title: 'Mrs.', fullName: 'Soniya', age: 23, ageUnit: 'Years', gender: 'Female', mobile: '9876543210' },
      items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [{ amount: cbc.mrp, mode: 'Cash' }],
      partnerPriceApplied: false,
    });
    repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Rahul', age: 29, ageUnit: 'Years', gender: 'Male', mobile: '9876543210' },
      items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });

    const matches = repo.findReturningByMobileOrQuery('9876543210');
    expect(matches.map((m) => m.fullName).sort()).toEqual(['Rahul', 'Soniya']);

    // Returning visit updates Soniya's current age to 24, but v1 snapshot stays 23
    repo.registerVisit({
      existingPatientId: v1.patientId,
      patient: { title: 'Mrs.', fullName: 'Soniya', age: 24, ageUnit: 'Years', gender: 'Female', mobile: '9876543210' },
      items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });
    expect(repo.getPatientDetail(v1.id).patientSnapshot.age).toBe(23);
    store.close();
  });

  it('expands packages into visit_tests, handles split payments, item removal, and refunds', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-pkg-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const pkg = repo.listPackages()[0];

    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Amit', age: 35, ageUnit: 'Years', gender: 'Male', mobile: '9999999999' },
      items: [{ kind: 'package', id: pkg.id, itemDiscount: 50 }],
      visitDiscount: 50,
      payments: [{ amount: 200, mode: 'Cash' }, { amount: 200, mode: 'UPI' }],
      partnerPriceApplied: false,
    });

    expect(visit.visitTests.length).toBe(pkg.groupIds.length);
    expect(visit.total).toBe(Math.max(0, pkg.mrp - 100));
    expect(visit.paidAmount).toBe(400);

    const updated = repo.recordPayment(visit.id, { amount: 100, mode: 'Cash', isRefund: true, note: 'Adjustment' });
    expect(updated.paidAmount).toBe(300);

    const afterRemove = repo.removeBillingItemFromVisit(visit.id, visit.billingItems[0].id);
    expect(afterRemove.visitTests.length).toBe(0);
    expect(afterRemove.total).toBe(0);
    store.close();
  });

  it('saves report results with derived values, collects samples, updates dashboard, and restores JSON backup', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-flow-'));
    const store = await SqliteStore.open(path.join(dir, 'db.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);
    const lft = repo.listTestGroups().find((g) => g.code === 'LFT101')!;

    const visit = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Vikram', age: 40, ageUnit: 'Years', gender: 'Male', mobile: '9111122222' },
      items: [{ kind: 'group', id: lft.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [{ amount: lft.mrp, mode: 'UPI' }],
      partnerPriceApplied: false,
    });

    const vt = visit.visitTests[0];
    repo.markSamplesCollected([vt.id]);

    const tbil = vt.results.find((r) => r.parameterCode === 'TBIL')!;
    const dbil = vt.results.find((r) => r.parameterCode === 'DBIL')!;
    const saved = repo.saveVisitResults(
      visit.id,
      [
        {
          visitTestId: vt.id,
          remarks: 'Mild hyperbilirubinemia',
          results: [
            { resultId: tbil.id, value: '2.5', note: '' },
            { resultId: dbil.id, value: '0.5', note: '' },
          ],
        },
      ],
      true,
    );

    const savedVt = saved.visitTests[0];
    expect(savedVt.status).toBe('completed');
    expect(savedVt.sampleCollected).toBe(true);
    expect(savedVt.results.find((r) => r.parameterCode === 'TBIL')?.flag).toBe('high');
    expect(savedVt.results.find((r) => r.parameterCode === 'IBIL')?.value).toBe('2');

    const stats = repo.getDashboardStats('today');
    expect(stats.patientsCount).toBe(1);
    expect(stats.reportsCompleted).toBe(1);

    const backup = repo.exportJsonBackup();
    repo.deleteTestGroup(lft.id);
    repo.restoreJsonBackup(backup);
    expect(repo.getPatientDetail(visit.id).patientSnapshot.fullName).toBe('Vikram');
    store.close();
  });
});
