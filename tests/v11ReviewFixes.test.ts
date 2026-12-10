import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { computeLeveyJenningsPoints } from '../src/lib/ageRangeUnits';
import { buildBatchReportPrintHtml } from '../src/shared/printTemplates';
import type { LabSettings, VisitDetail } from '../src/shared/types';

describe('v1.1 Final Review RED→GREEN regressions', () => {
  it('C1/C2/C3/I8: handles test_categories.sort_order, persists QC/category/snap_email/address/careOf across reopen, and clamps visit discount', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rx-rev-'));
    const dbPath = path.join(dir, 'lab.db');
    const bakDir = path.join(dir, 'bak');

    const store1 = await SqliteStore.open(dbPath, bakDir);
    const repo1 = new LabRepository(store1);

    const cat = repo1.upsertTestCategory('Serology');
    expect(cat.name).toBe('Serology');
    expect(repo1.listTestCategories().some((c) => c.name === 'Serology')).toBe(true);

    const ctrl = repo1.upsertQcControl({
      testName: 'Glucose',
      parameterName: 'FBS',
      controlLevel: 'Normal',
      lotNumber: 'L9',
      unit: 'mg/dL',
      targetMean: 100,
      sd: 5,
    });
    repo1.recordQcEntry({ controlId: ctrl.id, measuredValue: 103, runDate: '2026-12-10' });

    const fbs = repo1.listTestGroups().find((g) => g.code === 'FBS101')!;
    const visit = repo1.registerVisit({
      patient: { title: 'Mr.', fullName: 'Vikram', age: 40, ageUnit: 'Years', gender: 'Male', mobile: '9988776655' },
      items: [{ kind: 'group', id: fbs.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });

    repo1.updateVisitDetails(visit.id, {
      email: 'vikram@example.com',
      address: '42 MG Road',
      careOf: 'Sunita',
    });

    const discounted = repo1.updateVisitDiscount(visit.id, 999999);
    expect(discounted.discount).toBe(discounted.subtotal);
    expect(discounted.total).toBe(0);
    store1.close();

    // Reopen fresh from disk to confirm persistence
    const store2 = await SqliteStore.open(dbPath, bakDir);
    const repo2 = new LabRepository(store2);
    expect(repo2.listTestCategories().some((c) => c.name === 'Serology')).toBe(true);
    expect(repo2.listQcEntries(ctrl.id).length).toBe(1);
    const reloaded = repo2.getPatientDetail(visit.id);
    expect(reloaded.patientSnapshot.email).toBe('vikram@example.com');
    expect(reloaded.patientSnapshot.address).toBe('42 MG Road');
    expect(reloaded.patientSnapshot.careOf).toBe('Sunita');
    store2.close();
  });

  it('C4/I3/I6: isolates DRAFT watermark per unapproved visit in batches, reserves barcode height, and aligns single-point LJ Y-scale', () => {
    const settings = {
      labName: 'Apex Lab',
      paperSize: 'A4',
      orientation: 'portrait',
      showDraftWatermark: true,
      watermarkOpacity: 0.1,
      showBarcode: true,
      showQrCode: false,
    } as unknown as LabSettings;

    const baseVisit = (id: string, approved: boolean): VisitDetail => ({
      id,
      patientId: 'p1',
      invoiceNo: `INV-${id}`,
      patientSnapshot: { uid: `U-${id}`, title: 'Mr.', fullName: `Patient ${id}`, age: 30, ageUnit: 'Years', gender: 'Male', mobile: '999', email: '', address: '', careOf: '' },
      refererName: 'SELF',
      doctorName: '',
      partnerPriceApplied: false,
      isHomeCollection: false,
      collectionSlot: '',
      collectionAddress: '',
      subtotal: 100,
      discount: 0,
      total: 100,
      paidAmount: 100,
      balance: 0,
      visitDate: '2026-12-10T10:00:00Z',
      printMode: 'back_to_back',
      status: 'completed',
      billingItems: [],
      visitTests: [
        {
          id: `vt-${id}`,
          visitId: id,
          groupId: 'g1',
          billingItemId: 'b1',
          groupCode: 'FBS101',
          groupName: 'FBS',
          category: 'Bio',
          sampleType: 'Plasma',
          defaultMethod: '',
          mrp: 100,
          status: 'completed',
          approved,
          approvedAt: approved ? '2026-12-10T11:00:00Z' : null,
          approvedBy: approved ? 'Dr. A' : '',
          sampleCollected: true,
          sampleCollectedAt: '2026-12-10T10:05:00Z',
          collectedBy: '',
          completedAt: '2026-12-10T10:30:00Z',
          remarks: '',
          results: [{ id: `r-${id}`, visitTestId: `vt-${id}`, parameterId: 'p1', parameterCode: 'FBS', parameterName: 'Glucose', sectionHeading: '', unit: 'mg/dL', inputType: 'numeric', options: [], formula: '', value: '90', flag: 'normal', refDisplay: '70-100', refLow: 70, refHigh: 100, note: '', sortOrder: 1 }],
        },
      ],
      payments: [],
      previousVisits: [],
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:30:00Z',
    });

    const html = buildBatchReportPrintHtml([baseVisit('1', true), baseVisit('2', false)], settings, {
      letterhead: true,
      showSignature: false,
      layout: 'back_to_back',
    });

    // Exactly ONE DRAFT / UNAPPROVED occurrence (for visit 2 only), never position:fixed on whole doc
    expect(html.match(/DRAFT \/ UNAPPROVED/g)?.length).toBe(1);
    expect(html).not.toContain('position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-32deg)');
    expect(html).toContain('min-height:115px');

    // Single-entry LJ chart point at z=3 aligns to 45 on 240px SVG with padY=20
    const singlePt = computeLeveyJenningsPoints(
      [{ id: '1', controlId: 'c1', measuredValue: 115, zScore: 3, status: 'reject_3s', runDate: '2026-12-10', note: '', createdAt: '' }],
      680,
      240,
      48,
      20,
    );
    expect(singlePt[0].y).toBe(45);
  });
});
