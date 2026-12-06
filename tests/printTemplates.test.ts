import { describe, expect, it } from 'vitest';
import { buildReceiptPrintHtml, buildReportPrintHtml, buildSampleStickerHtml } from '../src/shared/printTemplates';

describe('printTemplates HTML generation', () => {
  const settings = {
    labName: 'Krishna Path Lab',
    tagline: 'Accurate Reports',
    address: 'Main Road',
    phones: '9876543210',
    email: 'lab@example.com',
    doctorName: 'Dr. Sharma MD',
    doctorQualification: 'MD Pathology',
    letterheadTopMarginMm: 38,
    letterheadBottomMarginMm: 22,
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
  } as any;

  const detail = {
    id: 'v1',
    invoiceNo: 'INV-1001',
    visitDate: '2026-12-06T10:00:00Z',
    patientSnapshot: { uid: '45064', title: 'Mrs.', fullName: 'Soniya', age: 23, ageUnit: 'Years', gender: 'Female' },
    doctorName: 'Dr. Dinash',
    refererName: 'Dinash',
    subtotal: 500, discount: 50, total: 450, paidAmount: 450, balance: 0,
    billingItems: [{ id: 'b1', name: 'CBC', code: 'CBC101', unitPrice: 500, itemDiscount: 50, netAmount: 450 }],
    payments: [{ id: 'pay1', amount: 450, mode: 'UPI', isRefund: false, paidAt: '2026-12-06T10:00:00Z' }],
    visitTests: [
      { id: 't1', groupName: 'CBC', status: 'completed', sampleType: 'EDTA', results: [{ parameterName: 'Haemoglobin', value: '10.2', flag: 'low', unit: 'g/dL', refDisplay: '12.0 - 15.0' }] },
      { id: 't2', groupName: 'ESR', status: 'completed', sampleType: 'EDTA', results: [{ parameterName: 'ESR 1hr', value: '14', flag: 'normal', unit: 'mm/hr', refDisplay: '0 - 20' }] },
    ],
  } as any;

  it('respects letterhead, independent signature toggle, and separate page-break mode', () => {
    const noLhWithSign = buildReportPrintHtml(detail, settings, { letterhead: false, showSignature: true, layout: 'separate' });
    expect(noLhWithSign).not.toContain('Krishna Path Lab');
    expect(noLhWithSign).toContain('38mm');
    expect(noLhWithSign).toContain('Dr. Sharma MD');
    expect(noLhWithSign).toContain('page-break-before: always');

    const noLhNoSign = buildReportPrintHtml(detail, settings, { letterhead: false, showSignature: false, layout: 'back_to_back' });
    expect(noLhNoSign).not.toContain('Dr. Sharma MD');
    expect(noLhNoSign).not.toContain('page-break-before: always');
  });

  it('generates A4, A5, 80mm, and 58mm receipts and sample barcode stickers', () => {
    for (const fmt of ['a4', 'a5', '80mm', '58mm'] as const) {
      const html = buildReceiptPrintHtml(detail, settings, fmt);
      expect(html).toContain('INV-1001');
      expect(html).toContain(fmt === '80mm' ? '80mm' : fmt === '58mm' ? '58mm' : fmt.toUpperCase());
    }
    const sticker = buildSampleStickerHtml(detail, detail.visitTests, settings);
    expect(sticker).toContain('45064');
    expect(sticker).toContain('<svg');
  });
});
