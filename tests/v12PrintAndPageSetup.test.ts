import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildReceiptPrintHtml, buildReportPrintHtml } from '../src/shared/printTemplates';
import type { LabSettings, VisitDetail } from '../src/shared/types';

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 's1',
    labName: 'Apex Diagnostics',
    tagline: 'Precision Testing',
    address: 'MG Road, Chandigarh',
    phones: '9876543210',
    email: 'care@apex.in',
    website: '',
    nablNumber: 'MC-4001',
    footerText: 'Verified electronically',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    doctorName: 'Dr. R. Verma',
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
    fullPageImageDataUrl: '',
    headerHeightMm: 10,
    footerHeightMm: 10,
    sidePaddingMm: 5,
    signatureOnLetterhead: true,
    doctorNameOnLetterhead: true,
    signatureOnPlain: true,
    doctorNameOnPlain: true,
    fontSizePx: 10,
    lineSpacing: 0,
    abnormalValueStyle: 'bold',
    abnormalSymbolStyle: 'letters',
    abnormalColorScheme: 'red-blue',
    signatoriesJson: '[]',
    invoiceHeaderJson: '{}',
    receiptFormatDefault: 'a5',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 45001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    updatedAt: '2026-12-10T00:00:00Z',
    ...overrides,
  };
}

const sampleVisit: VisitDetail = {
  id: 'v1',
  patientId: 'p1',
  invoiceNo: 'INV-1200',
  patientSnapshot: {
    uid: '45120',
    title: 'Mr.',
    fullName: 'Kabir Gill',
    age: 40,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876543210',
    email: '',
    address: '',
    careOf: '',
  },
  refererName: 'SELF',
  doctorName: 'Dr. Singh',
  partnerPriceApplied: false,
  isHomeCollection: false,
  collectionSlot: '',
  collectionAddress: '',
  subtotal: 500,
  discount: 0,
  total: 500,
  paidAmount: 500,
  balance: 0,
  visitDate: '2026-12-10T09:00:00Z',
  printMode: 'back_to_back',
  status: 'completed',
  billingItems: [
    { id: 'b1', visitId: 'v1', itemType: 'group', refId: 'g1', code: 'CBCCWE101', name: 'CBC', unitPrice: 500, itemDiscount: 0, netAmount: 500 },
  ],
  payments: [],
  visitTests: [
    {
      id: 'vt1',
      visitId: 'v1',
      groupId: 'g1',
      billingItemId: 'b1',
      groupCode: 'CBCCWE101',
      groupName: 'Complete Blood Count',
      category: 'Haematology',
      sampleType: 'EDTA',
      defaultMethod: 'Impedance',
      mrp: 500,
      status: 'completed',
      approved: true,
      approvedAt: '2026-12-10T10:00:00Z',
      approvedBy: 'Dr. Verma',
      sampleCollected: true,
      sampleCollectedAt: '2026-12-10T09:15:00Z',
      collectedBy: 'Ravi',
      completedAt: '2026-12-10T10:00:00Z',
      remarks: '',
      results: [
        {
          id: 'r1',
          visitTestId: 'vt1',
          parameterId: 'p-hb',
          parameterCode: 'HB',
          parameterName: 'Haemoglobin',
          sectionHeading: '',
          value: '9.8',
          unit: 'g/dL',
          flag: 'low',
          refDisplay: '13.0 - 17.0',
          inputType: 'numeric',
          options: [],
          formula: '',
          note: '',
          sortOrder: 1,
        },
        {
          id: 'r2',
          visitTestId: 'vt1',
          parameterId: 'p-wbc',
          parameterCode: 'WBC',
          parameterName: 'Total WBC',
          sectionHeading: '',
          value: '14200',
          unit: '/cumm',
          flag: 'high',
          refDisplay: '4000 - 11000',
          inputType: 'numeric',
          options: [],
          formula: '',
          note: '',
          sortOrder: 2,
        },
      ],
    },
  ],
  previousVisits: [],
  createdAt: '2026-12-10T09:00:00Z',
  updatedAt: '2026-12-10T10:00:00Z',
};

describe('v1.2 print templates and Reportify Pro Page Setup parity', () => {
  it('applies visible sheet padding/margins, full-page letterhead image, typography, and abnormal style/symbol/color', () => {
    const settings = makeSettings({
      fullPageImageDataUrl: 'data:image/png;base64,FULLPAGE_LH',
      headerHeightMm: 34,
      footerHeightMm: 22,
      sidePaddingMm: 8,
      fontSizePx: 12,
      lineSpacing: 1.4,
      abnormalValueStyle: 'underline',
      abnormalSymbolStyle: 'arrows',
      abnormalColorScheme: 'red-blue',
    });

    const html = buildReportPrintHtml(sampleVisit, settings, {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
    });

    // Screen preview & PDF must both reflect 34mm / 8mm / 22mm margins visibly inside .sheet or wrapper
    expect(html).toContain('34mm');
    expect(html).toContain('22mm');
    expect(html).toContain('8mm');
    expect(html).toMatch(/\.sheet\s*\{[^}]*padding:\s*34mm\s+8mm\s+22mm\s+8mm/);
    expect(html).toContain('data:image/png;base64,FULLPAGE_LH');
    expect(html).toContain('12px');
    expect(html).toContain('line-height: 1.4');
    expect(html).toContain('↓');
    expect(html).toContain('↑');
    expect(html).toContain('#2563eb');
    expect(html).toContain('#dc2626');
    expect(html).toContain('underline');

    const sepVisit: VisitDetail = {
      ...sampleVisit,
      visitTests: [
        sampleVisit.visitTests[0],
        { ...sampleVisit.visitTests[0], id: 'vt2', groupCode: 'ESR101', groupName: 'ESR' },
      ],
    };
    const multiPageLh = buildReportPrintHtml(sepVisit, settings, {
      letterhead: true,
      showSignature: true,
      layout: 'separate',
    });
    // Physical print enforces native @page margins so Page 2+ never prints inside pre-printed letterhead
    expect(multiPageLh).toContain('@page { size: A4 portrait; margin: 34mm 8mm 22mm 8mm; }');
    expect(multiPageLh).not.toContain('@page { size: A4 portrait; margin: 0; }');
    expect(multiPageLh).not.toContain('<tr class="lh-print-spacer">');
    expect(multiPageLh).toContain('.rx-lh-ref-bg { display: none !important; }');

    // Digital PDF with background image keeps margin:0 and uses non-collapsing block div spacer rows
    const multiPageDigitalBg = buildReportPrintHtml(sepVisit, settings, {
      letterhead: true,
      showSignature: true,
      layout: 'separate',
      keepLetterheadBgInPrint: true,
    });
    expect(multiPageDigitalBg).toContain('lh-print-spacer');
    expect(multiPageDigitalBg).toContain('height: 34mm');
    expect(multiPageDigitalBg).toContain('height: 22mm');
    expect(multiPageDigitalBg).toContain('padding: 0 8mm 0 8mm');
  });

  it('respects 2x2 signature display matrix and up to 3 signatories', () => {
    const signatoriesJson = JSON.stringify([
      { signatureImageDataUrl: 'data:image/png;base64,SIG_ONE', title: 'Dr. One', subTitle: 'MD Path' },
      { signatureImageDataUrl: 'data:image/png;base64,SIG_TWO', title: 'Dr. Two', subTitle: 'Microbiologist' },
      { signatureImageDataUrl: 'data:image/png;base64,SIG_THREE', title: 'Dr. Three', subTitle: 'Lab Director' },
    ]);
    const settings = makeSettings({
      signatoriesJson,
      signatureOnLetterhead: false,
      doctorNameOnLetterhead: true,
      signatureOnPlain: true,
      doctorNameOnPlain: false,
    });

    const lhHtml = buildReportPrintHtml(sampleVisit, settings, {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
    });
    expect(lhHtml).not.toContain('SIG_ONE');
    expect(lhHtml).toContain('Dr. One');
    expect(lhHtml).toContain('Dr. Two');
    expect(lhHtml).toContain('Dr. Three');

    const plainHtml = buildReportPrintHtml(sampleVisit, settings, {
      letterhead: false,
      showSignature: true,
      layout: 'back_to_back',
    });
    expect(plainHtml).toContain('SIG_ONE');
    expect(plainHtml).toContain('SIG_TWO');
    expect(plainHtml).toContain('SIG_THREE');
    expect(plainHtml).not.toContain('Dr. One');
  });

  it('renders custom invoice header configuration in receipts when present', () => {
    const settings = makeSettings({
      invoiceHeaderJson: JSON.stringify({
        logoImageDataUrl: 'data:image/png;base64,INV_LOGO',
        logoSide: 'right',
        headerHeightCm: 2.6,
        headerPaddingMm: 4,
        headerTexts: [
          { text: 'APEX DIAGNOSTICS PRIVATE LAB', align: 'left', bold: true, italic: false, underline: false, fontSizePx: 18, color: '#0f172a' },
          { text: '24x7 Pathology & Collection', align: 'left', bold: false, italic: false, underline: false, fontSizePx: 12, color: '#475569' },
        ],
      }),
    });

    const receiptHtml = buildReceiptPrintHtml(sampleVisit, settings, 'a5');
    expect(receiptHtml).toContain('INV_LOGO');
    expect(receiptHtml).toContain('APEX DIAGNOSTICS PRIVATE LAB');
    expect(receiptHtml).toContain('24x7 Pathology &amp; Collection');
    expect(receiptHtml).toContain('flex-direction:row-reverse');

    const tamperedReceipt = buildReceiptPrintHtml(
      sampleVisit,
      makeSettings({
        invoiceHeaderJson: JSON.stringify({
          logoImageDataUrl: '',
          logoSide: 'left',
          headerHeightCm: 'oops',
          headerPaddingMm: 'bad',
          headerTexts: [
            { text: 'SAFE LINE', align: 'left', bold: true, italic: false, underline: false, fontSizePx: 'bad', color: 'red;position:fixed' },
          ],
        }),
      }),
      'a5',
    );
    expect(tamperedReceipt).not.toContain('position:fixed');
    expect(tamperedReceipt).not.toContain('NaN');
  });

  it('uses Reportify Pro Page Setup copy without removed accent color/classic split fields', () => {
    const pageSetupSource = [
      fs.readFileSync(path.resolve(__dirname, '../src/pages/PageSetupPage.tsx'), 'utf8'),
      fs.readFileSync(path.resolve(__dirname, '../src/components/pageSetup/PrintPageSetupTab.tsx'), 'utf8'),
    ].join('\n');
    expect(pageSetupSource).toContain('Print Page Setup');
    expect(pageSetupSource).toContain('Signature');
    expect(pageSetupSource).toContain('Invoice');
    expect(pageSetupSource).toContain('Top Margin');
    expect(pageSetupSource).toContain('Bottom Margin');
    expect(pageSetupSource).toContain('Left Margin');
    expect(pageSetupSource).toContain('Right Margin');
    expect(pageSetupSource).toContain('Setup status');
    const invoiceTabSource = fs.readFileSync(path.resolve(__dirname, '../src/components/pageSetup/InvoiceTab.tsx'), 'utf8');
    expect(invoiceTabSource).toContain('Signature display');
    expect(invoiceTabSource).toContain('Typography &amp; abnormal values');
    expect(invoiceTabSource).toContain('Bottom Lines / Footer Text Items');
    expect(pageSetupSource).not.toContain('Accent Color');
    expect(pageSetupSource).not.toContain('Classic Split');
  });
});
