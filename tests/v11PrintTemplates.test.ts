import { describe, expect, it } from 'vitest';
import {
  buildBatchReportPrintHtml,
  buildCollectionSlipHtml,
  buildQcReportHtml,
  buildReceiptPrintHtml,
  buildReportPrintHtml,
} from '../src/shared/printTemplates';
import type { LabSettings, QcControl, QcEntry, VisitDetail } from '../src/shared/types';

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 'default-lab-settings',
    labName: 'Apex Diagnostics',
    tagline: 'Precision Pathology',
    address: 'MG Road, Pune',
    phones: '9876543210',
    email: 'lab@apex.in',
    website: 'apex.in',
    nablNumber: 'MC-4521',
    footerText: 'Digitally verified report. Results relate to sample tested.',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    doctorName: 'Dr. Meera Kulkarni',
    doctorQualification: 'MD Pathology',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: 'Rohan Joshi',
    techQualification: 'DMLT',
    techSignatureDataUrl: '',
    showSignatureDefault: true,
    letterheadDefault: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 10,
    marginBottomMm: 12,
    marginLeftMm: 12,
    marginRightMm: 12,
    letterheadTopMarginMm: 36,
    letterheadBottomMarginMm: 22,
    letterheadLeftMarginMm: 12,
    letterheadRightMarginMm: 12,
    fontFamily: 'Arial',
    fontSizePt: 11,
    rowDensity: 'normal',
    headerStyle: 'classic_split',
    accentColor: '#1E4FC2',
    showQrCode: true,
    showBarcode: true,
    showTestMethod: true,
    showPageNumbers: true,
    showCollectedReportedTimes: true,
    showDraftWatermark: true,
    receiptFormatDefault: 'a4',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 1001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 101,
    updatedAt: '2026-12-10T00:00:00Z',
    ...overrides,
  };
}

function makeVisit(overrides: Partial<VisitDetail> = {}, approved = true): VisitDetail {
  return {
    id: 'v-1',
    patientId: 'p-1',
    invoiceNo: 'INV-101',
    patientSnapshot: {
      uid: '45001',
      title: 'Mr.',
      fullName: 'Aarav Sharma',
      age: 32,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9876500001',
      email: '',
      address: '',
      careOf: '',
    },
    refererName: 'Dr. Verma',
    doctorName: 'Dr. Nair',
    partnerPriceApplied: false,
    isHomeCollection: false,
    collectionSlot: '',
    collectionAddress: '',
    subtotal: 350,
    discount: 0,
    total: 350,
    paidAmount: 350,
    balance: 0,
    visitDate: '2026-12-10T09:00:00Z',
    printMode: 'separate',
    status: 'completed',
    billingItems: [
      {
        id: 'bi-1',
        visitId: 'v-1',
        itemType: 'group',
        refId: 'g-1',
        code: 'CBCCWE101',
        name: 'Complete Blood Count',
        unitPrice: 350,
        itemDiscount: 0,
        netAmount: 350,
      },
    ],
    visitTests: [
      {
        id: 'vt-1',
        visitId: 'v-1',
        groupId: 'g-1',
        billingItemId: 'bi-1',
        groupCode: 'CBCCWE101',
        groupName: 'Complete Blood Count',
        category: 'Haematology',
        sampleType: 'EDTA Whole Blood',
        defaultMethod: 'Electrical Impedance',
        mrp: 350,
        status: 'completed',
        approved,
        approvedAt: approved ? '2026-12-10T11:00:00Z' : null,
        approvedBy: approved ? 'Dr. Meera Kulkarni' : '',
        sampleCollected: true,
        sampleCollectedAt: '2026-12-10T09:15:00Z',
        collectedBy: 'Suresh',
        completedAt: '2026-12-10T10:30:00Z',
        remarks: 'Correlate clinically',
        results: [
          {
            id: 'r-1',
            visitTestId: 'vt-1',
            parameterId: 'pm-1',
            parameterCode: 'HB',
            parameterName: 'Haemoglobin',
            sectionHeading: '',
            unit: 'g/dL',
            inputType: 'numeric',
            options: [],
            formula: '',
            value: '14.5',
            flag: 'normal',
            refDisplay: '13.0 - 17.0',
            refLow: 13,
            refHigh: 17,
            note: '',
            sortOrder: 1,
          },
        ],
      },
    ],
    payments: [{ id: 'pay-1', visitId: 'v-1', amount: 350, mode: 'UPI', isRefund: false, note: '', paidAt: '2026-12-10T09:05:00Z' }],
    previousVisits: [],
    createdAt: '2026-12-10T09:00:00Z',
    updatedAt: '2026-12-10T10:30:00Z',
    ...overrides,
  };
}

describe('v1.1 printTemplates Page Setup & clinical printouts', () => {
  it('applies Page Setup paper size, orientation, 4-side margins, font, density, accent color, NABL & custom footer', () => {
    const settings = makeSettings({
      paperSize: 'A5',
      orientation: 'landscape',
      marginTopMm: 14,
      marginRightMm: 16,
      marginBottomMm: 18,
      marginLeftMm: 15,
      fontFamily: 'Segoe UI',
      fontSizePt: 10,
      rowDensity: 'spacious',
      accentColor: '#0F766E',
      headerStyle: 'centered',
      showQrCode: false,
      showBarcode: false,
      showTestMethod: true,
      showCollectedReportedTimes: false,
    });
    const html = buildReportPrintHtml(makeVisit({}, true), settings, {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
    });

    expect(html).toContain('@page { size: A5 landscape; margin: 14mm 16mm 18mm 15mm; }');
    expect(html).toContain('Segoe UI');
    expect(html).toContain('#0F766E');
    expect(html).toContain('MC-4521');
    expect(html).toContain('Digitally verified report');
    expect(html).toContain('Electrical Impedance');
    expect(html).not.toContain('Collected on');
    expect(html).not.toContain('DRAFT / UNAPPROVED');

    // Without letterhead uses letterhead*MarginMm 4-side values
    const noLh = buildReportPrintHtml(
      makeVisit({}, true),
      makeSettings({
        letterheadTopMarginMm: 40,
        letterheadRightMarginMm: 14,
        letterheadBottomMarginMm: 24,
        letterheadLeftMarginMm: 15,
      }),
      { letterhead: false, showSignature: false, layout: 'separate' },
    );
    expect(noLh).toContain('@page { size: A4 portrait; margin: 40mm 14mm 24mm 15mm; }');
    expect(noLh).not.toContain('Apex Diagnostics');
  });

  it('renders DRAFT watermark for unapproved visits and dual signatures when enabled', () => {
    const html = buildReportPrintHtml(
      makeVisit({}, false),
      makeSettings({
        dualSignatureEnabled: true,
        showDraftWatermark: true,
        watermarkOpacity: 0.12,
      }),
      { letterhead: true, showSignature: true, layout: 'separate' },
    );
    expect(html).toContain('DRAFT / UNAPPROVED');
    expect(html).toContain('Rohan Joshi');
    expect(html).toContain('Dr. Meera Kulkarni');
  });

  it('builds Batch Report HTML, Collection Slip HTML, 58mm Receipt, and QC Report HTML', () => {
    const settings = makeSettings();
    const v1 = makeVisit({ id: 'v1', invoiceNo: 'INV-101' }, true);
    const v2 = makeVisit(
      {
        id: 'v2',
        invoiceNo: 'INV-102',
        patientSnapshot: {
          uid: '45002',
          title: 'Mrs.',
          fullName: 'Priya Nair',
          age: 29,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '999',
          email: '',
          address: '',
          careOf: '',
        },
      },
      true,
    );
    const batchHtml = buildBatchReportPrintHtml([v1, v2], settings, {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
    });
    expect(batchHtml).toContain('Aarav Sharma');
    expect(batchHtml).toContain('Priya Nair');
    expect(batchHtml).toContain('page-break-before: always');

    const homeVisit = makeVisit({
      isHomeCollection: true,
      collectionSlot: '2026-12-11 07:30 AM',
      collectionAddress: 'Flat 204, Baner',
    });
    const slipHtml = buildCollectionSlipHtml(homeVisit, settings);
    expect(slipHtml).toContain('SAMPLE COLLECTION SLIP');
    expect(slipHtml).toContain('HOME COLLECTION');
    expect(slipHtml).toContain('Flat 204, Baner');
    expect(slipHtml).toContain('EDTA Whole Blood');
    expect(slipHtml).toContain('<svg');

    const thermal58 = buildReceiptPrintHtml(v1, settings, '58mm');
    expect(thermal58).toContain('58mm');
    expect(thermal58).toContain('Complete Blood Count');

    const ctrl: QcControl = {
      id: 'qc-1',
      testName: 'Biochemistry',
      parameterName: 'Glucose',
      controlLevel: 'Normal L1',
      lotNumber: 'LOT-88',
      unit: 'mg/dL',
      targetMean: 100,
      sd: 5,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const entries: QcEntry[] = [
      { id: 'e1', controlId: 'qc-1', measuredValue: 102, zScore: 0.4, status: 'in_control', runDate: '2026-12-10', note: 'OK', createdAt: '2026-12-10T08:00:00Z' },
      { id: 'e2', controlId: 'qc-1', measuredValue: 117, zScore: 3.4, status: 'reject_3s', runDate: '2026-12-10', note: 'Recalibrate', createdAt: '2026-12-10T09:00:00Z' },
    ];
    const qcHtml = buildQcReportHtml(ctrl, entries, settings);
    expect(qcHtml).toContain('LOT-88');
    expect(qcHtml).toContain('reject_3s');
  });
});
