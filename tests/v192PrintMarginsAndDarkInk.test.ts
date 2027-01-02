import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { buildReceiptPrintHtml, buildReportPrintHtml, buildBatchReportPrintHtml } from '../src/shared/printTemplates';
import type { LabSettings, VisitDetail } from '../src/shared/types';

const require = createRequire(import.meta.url);
const styleMod = require('../firebase-hosting/partner-report-style.js') as {
  applyReportStyleAndQr: (baseHtml: string, opts: Record<string, unknown>) => string;
};

function makeSettings(overrides?: Partial<LabSettings>): LabSettings {
  return {
    id: 'default',
    labName: 'Krishna Computerized Lab',
    tagline: 'Trusted Pathology',
    address: 'Tohana',
    phones: '9876543210',
    email: '',
    website: '',
    nablNumber: '',
    footerText: 'End of Report',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: true,
    watermarkMode: 'text',
    watermarkText: 'CONFIDENTIAL',
    watermarkOpacity: 0.08,
    doctorName: 'Dr. Manoj Garg',
    doctorQualification: 'MD Pathology',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: 'D.M.L.T.',
    techQualification: '',
    techSignatureDataUrl: '',
    showSignatureDefault: false,
    letterheadDefault: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 8,
    marginBottomMm: 10,
    marginLeftMm: 10,
    marginRightMm: 10,
    letterheadTopMarginMm: 38,
    letterheadBottomMarginMm: 24,
    letterheadLeftMarginMm: 9,
    letterheadRightMarginMm: 11,
    headerHeightMm: 38,
    footerHeightMm: 24,
    sidePaddingMm: 10,
    fullPageImageDataUrl: 'data:image/png;base64,PREPRINTED_LH',
    fontFamily: 'Arial, Helvetica, sans-serif',
    fontSizePt: 10.5,
    rowDensity: 'normal',
    headerStyle: 'classic_split',
    accentColor: '#1e4fc2',
    showQrCode: true,
    showBarcode: true,
    showTestMethod: true,
    showPageNumbers: true,
    showCollectedReportedTimes: true,
    showDraftWatermark: true,
    abnormalValueStyle: 'bold',
    abnormalSymbolStyle: 'letters',
    abnormalColorScheme: 'red-blue',
    receiptFormatDefault: '80mm',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 45001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    updatedAt: '2027-01-02T12:00:00.000Z',
    ...overrides,
  };
}

function makeMultiTestVisit(): VisitDetail {
  return {
    id: 'v-192',
    patientId: 'p-1',
    invoiceNo: 'INV-1920',
    reportToken: 'tok192abcdef',
    patientSnapshot: {
      uid: '45010',
      title: 'Mr.',
      fullName: 'Ramesh Kumar',
      age: 42,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9876543210',
      email: '',
      address: 'Tohana',
      careOf: '',
    },
    refererId: null,
    refererName: 'SELF',
    doctorName: 'Dr. Garg',
    partnerPriceApplied: false,
    isHomeCollection: false,
    collectionSlot: '',
    collectionAddress: '',
    subtotal: 600,
    discount: 0,
    total: 600,
    paidAmount: 600,
    balance: 0,
    visitDate: '2027-01-02T10:00:00.000Z',
    printMode: 'back_to_back',
    status: 'completed',
    billingItems: [
      { id: 'bi1', visitId: 'v-192', itemType: 'group', refId: 'g1', code: 'CBC', name: 'CBC', unitPrice: 300, itemDiscount: 0, netAmount: 300 },
      { id: 'bi2', visitId: 'v-192', itemType: 'group', refId: 'g2', code: 'LFT', name: 'LFT', unitPrice: 300, itemDiscount: 0, netAmount: 300 },
    ],
    payments: [{ id: 'pay1', visitId: 'v-192', amount: 600, mode: 'Cash', isRefund: false, paidAt: '2027-01-02T10:00:00.000Z', note: '' }],
    previousVisits: [],
    createdAt: '2027-01-02T10:00:00.000Z',
    updatedAt: '2027-01-02T10:00:00.000Z',
    visitTests: [
      {
        id: 'vt1',
        visitId: 'v-192',
        groupId: 'g1',
        billingItemId: 'bi1',
        groupCode: 'CBC',
        groupName: 'Complete Blood Count',
        category: 'Hematology',
        sampleType: 'EDTA',
        defaultMethod: 'Auto Analyzer',
        mrp: 300,
        status: 'completed',
        approved: false,
        sampleCollected: true,
        remarks: 'Repeat if clinically indicated.',
        results: [
          {
            id: 'r1',
            visitTestId: 'vt1',
            parameterId: 'pm1',
            parameterCode: 'HB',
            parameterName: 'Hemoglobin',
            sectionHeading: '',
            unit: 'g/dL',
            inputType: 'numeric',
            options: [],
            formula: '',
            value: '10.2',
            flag: 'low',
            refDisplay: '13.0 - 17.0',
            note: 'Low value verified',
            sortOrder: 1,
          },
          {
            id: 'r2',
            visitTestId: 'vt1',
            parameterId: 'pm2',
            parameterCode: 'WBC',
            parameterName: 'Total Leucocyte Count',
            sectionHeading: '',
            unit: '/cumm',
            inputType: 'numeric',
            options: [],
            formula: '',
            value: '7200',
            flag: 'normal',
            refDisplay: '4000 - 11000',
            note: '',
            sortOrder: 2,
          },
        ],
      },
      {
        id: 'vt2',
        visitId: 'v-192',
        groupId: 'g2',
        billingItemId: 'bi2',
        groupCode: 'LFT',
        groupName: 'Liver Function Test',
        startOnNewPage: true,
        category: 'Biochemistry',
        sampleType: 'Serum',
        defaultMethod: 'Photometry',
        mrp: 300,
        status: 'completed',
        approved: true,
        sampleCollected: true,
        remarks: '',
        results: [
          {
            id: 'r3',
            visitTestId: 'vt2',
            parameterId: 'pm3',
            parameterCode: 'TBIL',
            parameterName: 'Bilirubin Total',
            sectionHeading: '',
            unit: 'mg/dL',
            inputType: 'numeric',
            options: [],
            formula: '',
            value: '2.8',
            flag: 'high',
            refDisplay: '0.2 - 1.2',
            note: '',
            sortOrder: 1,
          },
        ],
      },
    ],
  };
}

describe('v1.9.2 Back-to-Back Letterhead Margins & Full Dark Jet-Black Print Ink', () => {
  it('uses native @page margins on desktop back-to-back print and hides ref BG + spacer rows', () => {
    const visit = makeMultiTestVisit();
    const settings = makeSettings();

    const html = buildReportPrintHtml(visit, settings, {
      letterhead: true,
      letterheadMode: 'lab',
      customLetterheadDataUrl: 'data:image/png;base64,PREPRINTED_LH',
      customHeaderHeightMm: 42,
      customFooterHeightMm: 26,
      customLeftMarginMm: 7,
      customRightMarginMm: 13,
      showSignature: false,
      layout: 'back_to_back',
    });

    expect(html).toContain('@page { size: A4 portrait; margin: 42mm 13mm 26mm 7mm; }');
    expect(html).not.toContain('@page { size: A4 portrait; margin: 0; }');
    expect(html).not.toContain('<tr class="lh-print-spacer">');
    expect(html).toContain('.lh-print-spacer { display: none !important; }');
    expect(html).toContain('.lh-print-cell { padding: 0 !important; }');
    expect(html).toContain('.rx-lh-ref-bg { display: none !important; }');
    expect(html).toContain('padding: 42mm 13mm 26mm 7mm;'); // screen preview alignment preserved
    expect(html).toContain('break-before:page;page-break-before:always;');

    const batchHtml = buildBatchReportPrintHtml([visit, { ...visit, id: 'v-192-b' }], settings, {
      letterhead: true,
      letterheadMode: 'lab',
      customLetterheadDataUrl: 'data:image/png;base64,PREPRINTED_LH',
      customHeaderHeightMm: 42,
      customFooterHeightMm: 26,
      customLeftMarginMm: 7,
      customRightMarginMm: 13,
      showSignature: false,
      layout: 'back_to_back',
    });
    expect(batchHtml).toContain('@page { size: A4 portrait; margin: 42mm 13mm 26mm 7mm; }');
    expect(batchHtml).not.toContain('<tr class="lh-print-spacer">');
  });

  it('uses non-collapsing block div spacer rows for digital QR PDFs with full-bleed background', () => {
    const html = buildReportPrintHtml(makeMultiTestVisit(), makeSettings(), {
      letterhead: true,
      letterheadMode: 'lab',
      customLetterheadDataUrl: 'data:image/png;base64,PREPRINTED_LH',
      customHeaderHeightMm: 42,
      customFooterHeightMm: 26,
      customLeftMarginMm: 7,
      customRightMarginMm: 13,
      keepLetterheadBgInPrint: true,
      showSignature: false,
      layout: 'back_to_back',
    });

    expect(html).toContain('@page { size: A4 portrait; margin: 0; }');
    expect(html).toContain('<div style="height: 42mm;line-height:0;font-size:0;">&nbsp;</div>');
    expect(html).toContain('<div style="height: 26mm;line-height:0;font-size:0;">&nbsp;</div>');
    expect(html).toContain('<tfoot class="rx-repeat-foot">');
    expect(html).toContain('.rx-repeat-foot { display: table-footer-group; }');
  });

  it('renders crisp jet-black #000000 print ink while preserving abnormal colors and watermarks', () => {
    const html = buildReportPrintHtml(makeMultiTestVisit(), makeSettings(), {
      letterhead: true,
      letterheadMode: 'lab',
      showSignature: true,
      showWatermark: true,
      layout: 'back_to_back',
    });

    expect(html).toContain('print-color-adjust: exact !important');
    expect(html).toContain('color: #000000 !important');
    expect(html).toContain('class="rx-meta-box"');
    expect(html).toContain('class="rx-col-head"');
    expect(html).toContain('class="rx-end-marker"');
    expect(html).toContain('class="rx-norm-val"');
    expect(html).toContain('class="rx-abn-val" style="font-weight:800;color:#2563eb');
    expect(html).toContain('class="rx-abn-val" style="font-weight:800;color:#dc2626');
    expect(html).toContain('class="rx-draft-watermark"');
    expect(html).toContain('class="rx-watermark"');
    expect(html).not.toContain('.rx-watermark, .rx-draft-watermark { color: #000000');

    const receipt80 = buildReceiptPrintHtml(makeMultiTestVisit(), makeSettings(), '80mm');
    expect(receipt80).toContain('print-color-adjust: exact !important');
    expect(receipt80).toContain('border-bottom:1px dashed #000000');
    expect(receipt80).toContain('color: #000000 !important');
  });

  it('fixes partner-report-style.js multi-page margins and injects dark print CSS', () => {
    const legacyHtml =
      '<!doctype html><html><head></head><body>' +
      '<div class="sheet"><div class="visit-block"><table class="rx-visit-table">' +
      '<thead class="rx-repeat-head"><tr class="lh-print-spacer"><td style="height:30mm;"></td></tr><tr><td class="lh-print-cell">HDR</td></tr></thead>' +
      '<tfoot><tr class="lh-print-spacer"><td style="height:20mm;"></td></tr></tfoot>' +
      '<tbody><tr><td class="lh-print-cell">HB: 13.5</td></tr></tbody></table></div></div></body></html>';

    const physicalPartner = styleMod.applyReportStyleAndQr(legacyHtml, {
      mode: 'partner',
      template: { id: 'p1', name: 'City Clinic', dataUrl: 'data:image/png;base64,P_LH', topMarginMm: 40, bottomMarginMm: 25, leftMarginMm: 9, rightMarginMm: 11 },
      keepBgInPrint: false,
    });
    expect(physicalPartner).toContain('@page{size:A4 portrait;margin:40mm 11mm 25mm 9mm;}');
    expect(physicalPartner).toContain('.lh-print-spacer{display:none !important;}');
    expect(physicalPartner).toContain('.rx-lh-ref-bg{display:none !important;}');
    expect(physicalPartner).toContain('print-color-adjust:exact !important');
    expect(physicalPartner).toContain('color:#000000 !important');

    const digitalPartner = styleMod.applyReportStyleAndQr(legacyHtml, {
      mode: 'partner',
      template: { id: 'p1', name: 'City Clinic', dataUrl: 'data:image/png;base64,P_LH', topMarginMm: 40, bottomMarginMm: 25, leftMarginMm: 9, rightMarginMm: 11 },
      keepBgInPrint: true,
    });
    expect(digitalPartner).toContain('@page{size:A4 portrait;margin:0;}');
    expect(digitalPartner).toContain('<div style="height:40mm;line-height:0;font-size:0;">&nbsp;</div>');
    expect(digitalPartner).toContain('<div style="height:25mm;line-height:0;font-size:0;">&nbsp;</div>');
    expect(digitalPartner).toContain('<tfoot class="rx-repeat-foot">');
    // Old duplicate bare spacer tfoot must be replaced cleanly (only 1 tfoot remains)
    expect((digitalPartner.match(/<tfoot\b/gi) ?? []).length).toBe(1);
  });

  it('configures Electron printHtml with exact CSS margins, full color, and 100% scale', () => {
    const mainSrc = fs.readFileSync(path.resolve(__dirname, '../electron/main.ts'), 'utf8');
    expect(mainSrc).toContain("margins: { marginType: 'none' }");
    expect(mainSrc).toContain('color: true');
    expect(mainSrc).toContain('scaleFactor: 100');
    expect(mainSrc).toContain('scale: 1');
  });
});
