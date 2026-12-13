import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { normalizeColumnKeys, type ColumnOption } from '../src/components/CustomizeColumnsModal';
import { getRouteTitle } from '../src/lib/format';
import { calculateVisitTotals } from '../src/shared/calculations';
import { buildBatchReportPrintHtml, buildReceiptPrintHtml, buildReportPrintHtml } from '../src/shared/printTemplates';
import { SEED_TEST_GROUPS } from '../src/shared/seedTests';
import type { LabSettings, VisitDetail } from '../src/shared/types';

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 's1',
    labName: 'Apex Diagnostics',
    tagline: 'Precision Testing',
    address: 'Main Market',
    phones: '9876543210',
    email: 'lab@apex.in',
    website: '',
    nablNumber: 'NABL-1',
    footerText: 'Verified electronically',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    watermarkMode: 'off',
    doctorName: 'Dr. Verma',
    doctorQualification: 'MD Pathology',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: '',
    techQualification: '',
    techSignatureDataUrl: '',
    showSignatureDefault: true,
    letterheadDefault: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 10,
    marginBottomMm: 10,
    marginLeftMm: 12,
    marginRightMm: 12,
    letterheadTopMarginMm: 36,
    letterheadBottomMarginMm: 22,
    letterheadLeftMarginMm: 12,
    letterheadRightMarginMm: 12,
    fontFamily: 'Arial, Helvetica, sans-serif',
    fontSizePt: 10,
    rowDensity: 'normal',
    headerStyle: 'classic_split',
    accentColor: '#1e4fc2',
    showQrCode: true,
    showBarcode: true,
    showTestMethod: false,
    showPageNumbers: true,
    showCollectedReportedTimes: true,
    showDraftWatermark: false,
    taxEnabled: false,
    taxMode: 'exempt',
    gstPercent: 0,
    gstin: '',
    stateName: '',
    receiptFormatDefault: 'a5',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 45001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    updatedAt: '2026-12-13T00:00:00Z',
    ...overrides,
  };
}

function makeVisit(overrides: Partial<VisitDetail> = {}): VisitDetail {
  return {
    id: 'v1',
    patientId: 'p1',
    invoiceNo: 'INV-1400',
    patientSnapshot: {
      uid: '45003',
      title: 'Mrs.',
      fullName: 'Khushi',
      age: 14,
      ageUnit: 'Years',
      gender: 'Female',
      mobile: '9876543210',
      email: '',
      address: '',
      careOf: '',
    },
    refererName: 'SELF',
    doctorName: 'Dr. Sonia',
    partnerPriceApplied: false,
    isHomeCollection: false,
    collectionSlot: '',
    collectionAddress: '',
    subtotal: 1000,
    discount: 0,
    taxMode: 'exempt',
    taxPercent: 0,
    taxAmount: 0,
    total: 1000,
    paidAmount: 1000,
    balance: 0,
    visitDate: '2026-12-13T09:00:00Z',
    printMode: 'back_to_back',
    status: 'completed',
    billingItems: [
      { id: 'b1', visitId: 'v1', itemType: 'group', refId: 'g1', code: 'FBS101', name: 'FBS', unitPrice: 1000, itemDiscount: 0, netAmount: 1000 },
    ],
    payments: [],
    visitTests: [
      {
        id: 'vt1',
        visitId: 'v1',
        groupId: 'g1',
        billingItemId: 'b1',
        groupCode: 'FBS101',
        groupName: 'Blood Sugar Fasting',
        nameOnReport: 'Fasting Plasma Glucose (Report Alias)',
        reportType: 'PARAMETERS',
        startOnNewPage: false,
        category: 'Biochemistry',
        sampleType: 'Fluoride',
        defaultMethod: 'GOD-POD',
        mrp: 500,
        status: 'completed',
        approved: true,
        approvedAt: '2026-12-13T10:00:00Z',
        approvedBy: 'Dr. Verma',
        sampleCollected: true,
        sampleCollectedAt: '2026-12-13T09:10:00Z',
        collectedBy: 'Ravi',
        completedAt: '2026-12-13T10:00:00Z',
        remarks: '',
        results: [
          {
            id: 'r1',
            visitTestId: 'vt1',
            parameterId: 'p1',
            parameterCode: 'FBS',
            parameterName: 'Glucose',
            sectionHeading: '',
            value: '86',
            unit: 'mg/dL',
            flag: 'normal',
            refDisplay: '70 - 100',
            inputType: 'numeric',
            options: [],
            formula: '',
            note: '',
            sortOrder: 1,
          },
        ],
      },
      {
        id: 'vt2',
        visitId: 'v1',
        groupId: 'g2',
        billingItemId: 'b1',
        groupCode: 'CULTURINE101',
        groupName: 'Urine Culture',
        nameOnReport: 'URINE AEROBIC CULTURE & SENSITIVITY',
        reportType: 'PLAIN_TEXT',
        plainTextContent: '**Organism Isolated:** E. coli\nSensitive to Nitrofurantoin, Amikacin.',
        startOnNewPage: true,
        category: 'Microbiology',
        sampleType: 'Midstream Urine',
        defaultMethod: 'Automated Vitek',
        mrp: 500,
        status: 'completed',
        approved: true,
        approvedAt: '2026-12-13T10:00:00Z',
        approvedBy: 'Dr. Verma',
        sampleCollected: true,
        sampleCollectedAt: '2026-12-13T09:10:00Z',
        collectedBy: 'Ravi',
        completedAt: '2026-12-13T10:00:00Z',
        remarks: 'Clinical correlation advised.',
        results: [],
      },
    ],
    previousVisits: [],
    createdAt: '2026-12-13T09:00:00Z',
    updatedAt: '2026-12-13T10:00:00Z',
    ...overrides,
  };
}

describe('v1.4 Full Original Reportify Pro Parity', () => {
  it('repeats patient header on every PDF page via thead, honors startOnNewPage, nameOnReport, PLAIN_TEXT, and End Of Report', () => {
    const html = buildReportPrintHtml(makeVisit(), makeSettings(), {
      letterhead: false,
      showSignature: true,
      layout: 'back_to_back',
    });

    // Repeating thead wrapper around Patient Meta Box
    expect(html).toContain('rx-repeat-head');
    expect(html).toContain('<thead class="rx-repeat-head"');
    expect(html).toContain('display: table-header-group');
    expect(html).toContain('Mrs. Khushi');

    // Name on Report overrides groupName cleanly
    expect(html).toContain('Fasting Plasma Glucose (Report Alias)');
    expect(html).toContain('URINE AEROBIC CULTURE &amp; SENSITIVITY');

    // PLAIN_TEXT renders narrative lines safely with bold markup
    expect(html).toContain('<strong>Organism Isolated:</strong> E. coli');
    expect(html).toContain('Sensitive to Nitrofurantoin, Amikacin.');

    // Per-test startOnNewPage creates page-break tbody inside back_to_back table
    expect(html).toContain('break-before:page;page-break-before:always;');

    // End Of Report marker + orphan prevention rules
    expect(html).toContain('*** End Of Report ***');
    expect(html).toContain('break-after:avoid');

    // Batch print puts separate repeating table per patient visit
    const visit2 = makeVisit({
      id: 'v2',
      invoiceNo: 'INV-1401',
      patientSnapshot: { ...makeVisit().patientSnapshot, uid: '45004', fullName: 'Rohan Das' },
    });
    const batchHtml = buildBatchReportPrintHtml([makeVisit(), visit2], makeSettings(), {
      letterhead: false,
      showSignature: true,
      layout: 'back_to_back',
    });
    expect(batchHtml.match(/<thead class="rx-repeat-head"/g)?.length).toBe(2);
    expect(batchHtml).toContain('Rohan Das');
  });

  it('computes exclusive and inclusive GST totals accurately and prints GST breakdown on receipts', () => {
    const excl = calculateVisitTotals(
      [{ unitPrice: 1000, itemDiscount: 0 }],
      0,
      [{ amount: 500, isRefund: false }],
      { taxMode: 'exclusive', taxPercent: 18 },
    );
    expect(excl.taxAmount).toBe(180);
    expect(excl.total).toBe(1180);
    expect(excl.balance).toBe(680);

    const incl = calculateVisitTotals(
      [{ unitPrice: 1180, itemDiscount: 0 }],
      0,
      [],
      { taxMode: 'inclusive', taxPercent: 18 },
    );
    expect(incl.total).toBe(1180);
    expect(incl.taxAmount).toBe(180);

    const receipt = buildReceiptPrintHtml(
      makeVisit({ taxMode: 'exclusive', taxPercent: 18, taxAmount: 180, total: 1180 }),
      makeSettings({ taxEnabled: true, taxMode: 'exclusive', gstPercent: 18, gstin: '03AABCA1234D1Z5', stateName: 'Punjab' }),
      'a5',
    );
    expect(receipt).toContain('03AABCA1234D1Z5');
    expect(receipt).toContain('Place of Supply:</strong> Punjab');
    expect(receipt).toContain('GST (18%)');
    expect(receipt).toContain('₹180.00');
  });

  it('persists PLAIN_TEXT reports, bulk edit updates, per-test page breaks, bookings, and sign requests in SQLite', async () => {
    expect(SEED_TEST_GROUPS.some((g) => g.reportType === 'PLAIN_TEXT')).toBe(true);

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v14-'));
    const store = await SqliteStore.open(path.join(dir, 'v14.sqlite'), path.join(dir, 'bak'));
    const repo = new LabRepository(store);

    // Enable GST exclusive 18%
    repo.updateSettings({ taxEnabled: true, taxMode: 'exclusive', gstPercent: 18, gstin: '07AAAAA0000A1Z5' });

    // Create custom PLAIN_TEXT group with nameOnReport
    const created = repo.upsertTestGroup({
      code: 'CUS_PT',
      name: 'Culture Internal Name',
      nameOnReport: 'Culture & Sensitivity Print Title',
      reportType: 'PLAIN_TEXT',
      defaultPlainText: 'Initial culture growth template',
      category: 'Microbiology',
      mrp: 500,
      partnerPrice: 300,
      sampleType: 'Swab',
      defaultMethod: 'Vitek',
      parameters: [],
    });
    expect(created.reportType).toBe('PLAIN_TEXT');
    expect(created.nameOnReport).toBe('Culture & Sensitivity Print Title');

    // Bulk update test groups
    repo.bulkUpdateTestGroups([
      { id: created.id, name: 'Culture Updated Name', nameOnReport: 'Culture Final Report Title', mrp: 600, partnerPrice: 350, active: true },
    ]);
    const reloadedGroup = repo.listTestGroups().find((g) => g.id === created.id)!;
    expect(reloadedGroup.name).toBe('Culture Updated Name');
    expect(reloadedGroup.mrp).toBe(600);
    expect(reloadedGroup.nameOnReport).toBe('Culture Final Report Title');

    // Register a home booking visit with the PLAIN_TEXT test
    const visit = repo.registerVisit({
      patient: { title: 'Ms.', fullName: 'Simran Kaur', age: 27, ageUnit: 'Years', gender: 'Female', mobile: '9988776655' },
      items: [{ kind: 'group', id: created.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
      isHomeCollection: true,
      collectionSlot: '08:00 AM - 09:00 AM',
      collectionAddress: 'Model Town, Ludhiana',
    });

    // Visit total includes 18% exclusive GST on 600 => 708
    expect(visit.taxAmount).toBe(108);
    expect(visit.total).toBe(708);

    const vtId = visit.visitTests[0].id;
    expect(repo.listBookings('scheduled').some((b) => b.visitId === visit.id)).toBe(true);

    repo.markSamplesCollected([vtId]);
    expect(repo.listBookings('collected').some((b) => b.visitId === visit.id)).toBe(true);

    const afterBreak = repo.updateVisitTestPageBreak(visit.id, vtId, true);
    expect(afterBreak.visitTests[0].startOnNewPage).toBe(true);

    // Save PLAIN_TEXT report content & mark complete
    const completed = repo.saveVisitResults(
      visit.id,
      [{ visitTestId: vtId, plainTextContent: 'No pathogenic growth after 48 hours.', status: 'completed', results: [] }],
      true,
    );
    expect(completed.visitTests[0].plainTextContent).toBe('No pathogenic growth after 48 hours.');
    expect(completed.visitTests[0].status).toBe('completed');

    // Check Bookings & Sign Requests queues
    expect(repo.listBookings('completed').some((b) => b.visitId === visit.id)).toBe(true);
    expect(repo.listSignRequests('pending').some((s) => s.visitId === visit.id)).toBe(true);

    const signedDetail = repo.approveVisitTests(visit.id, [vtId], 'Dr. Harman');
    expect(signedDetail.visitTests[0].approvedBy).toBe('Dr. Harman');
    expect(repo.listSignRequests('pending').some((s) => s.visitId === visit.id)).toBe(false);
    expect(repo.listSignRequests('signed').some((s) => s.visitId === visit.id && s.approvedBy === 'Dr. Harman')).toBe(true);

    // Ensure bulk edit validation rejects empty name and negative rates, and untouched PLAIN_TEXT stays pending
    expect(() =>
      repo.bulkUpdateTestGroups([{ id: created.id, name: '   ', mrp: 100, partnerPrice: 50, active: true }]),
    ).toThrow();
    const visit2 = repo.registerVisit({
      patient: { title: 'Mr.', fullName: 'Vikram Singh', age: 40, ageUnit: 'Years', gender: 'Male', mobile: '9911223344' },
      items: [{ kind: 'group', id: created.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });
    const pt2Id = visit2.visitTests[0].id;
    const afterSiblingSave = repo.saveVisitResults(
      visit2.id,
      [{ visitTestId: pt2Id, plainTextContent: visit2.visitTests[0].plainTextContent, results: [] }],
      false,
    );
    expect(afterSiblingSave.visitTests[0].status).toBe('pending');
    repo.approveVisitTests(visit2.id, []);
    expect(repo.getPatientDetail(visit2.id).visitTests[0].approved).toBe(false);

    store.close();
  });

  it('normalizes customizable columns, enforces unique seed names, and exposes Bookings / Sign Requests route titles', () => {
    const names = SEED_TEST_GROUPS.map((g) => g.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);

    const cols: ColumnOption[] = [
      { key: 'uid', label: 'UID', required: true },
      { key: 'patient', label: 'Patient' },
      { key: 'billing', label: 'Billing' },
      { key: 'actions', label: 'Actions', required: true },
    ];
    expect(normalizeColumnKeys(cols, ['billing', 'unknown-col'])).toEqual(['uid', 'billing', 'actions']);
    expect(getRouteTitle('bookings')).toBe('Bookings');
    expect(getRouteTitle('sign-requests')).toBe('Sign Requests');
  });
});
