import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { renderQrSvg } from '../src/shared/codes';
import { AUTH_PORTAL_BASE_URL, QR_PORTAL_BASE_URL } from '../src/shared/firebaseConfig';
import { buildQrPortalReportHtml, buildReceiptPrintHtml, buildReportPrintHtml } from '../src/shared/printTemplates';
import { resolvePageConfig } from '../src/shared/templates/helpers';

describe('v1.7.2 Bill UPI Payment QR + Bank IFSC, Refer-By Isolation, Clamped Blank Margin & Camera Portal', () => {
  it('prints lab UPI payment QR + IFSC bank details on bills (never report PDF QR) and supports all payment modes', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v172-bill-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);
      const updated = repo.updateSettings({
        paymentUpiId: 'citylab@okicici',
        paymentUpiName: 'City Lab',
        bankName: 'HDFC Bank',
        bankAccountHolder: 'City Diagnostics',
        bankAccountNumber: '50200012345678',
        bankIfsc: 'hdfc0001234',
        bankBranch: 'Civil Lines',
        acceptedPaymentMethods: 'Cash, UPI, Card, Net Banking / NEFT / IMPS, Cheque',
        marginTopMm: 36, // simulate stale legacy DB value
        headerHeightMm: 36,
        fullPageImageDataUrl: '',
      });

      expect(updated.paymentUpiId).toBe('citylab@okicici');
      expect(updated.bankIfsc).toBe('HDFC0001234');
      expect(updated.bankAccountNumber).toBe('50200012345678');

      const group = repo.listTestGroups()[0];
      const visit = repo.registerVisit({
        patient: {
          title: 'Mr.',
          fullName: 'harman',
          age: 24,
          ageUnit: 'Years',
          gender: 'Male',
          mobile: '7529836605',
          email: '',
          address: '',
          careOf: '',
        },
        customRefererName: 'Dr Manoj Garg',
        partnerPriceApplied: false,
        items: [{ kind: 'group', id: group.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [{ amount: 100, mode: 'Net Banking' }],
      });

      // 1) Doctor Name stays blank when only Refer By is filled (never duplicates Dr Manoj Garg)
      expect(visit.refererName).toBe('Dr Manoj Garg');
      expect(visit.doctorName).toBe('');

      const reportHtml = buildReportPrintHtml(visit, updated, {
        layout: 'separate',
        letterhead: true,
        showSignature: false,
      });
      expect(reportHtml).toContain('Dr Manoj Garg');
      expect(reportHtml).toContain('Doctor Name</td><td>: -</td>');
      expect(reportHtml).toContain(renderQrSvg(`${QR_PORTAL_BASE_URL}/?t=${visit.reportToken}`, 82));

      // 2) Stale marginTopMm=36 clamps cleanly to <= 20mm on Blank Paper (With Letterhead)
      const blankCfg = resolvePageConfig(updated, true);
      expect(blankCfg.marginTopMm).toBe(20);
      const stationeryCfg = resolvePageConfig(updated, false);
      expect(stationeryCfg.marginTopMm).toBe(36);

      // 3) Bill prints bare UPI Payment QR (NO "Scan to Pay ₹...", keeps UPI:, barcode in top panel), Bank/IFSC & all modes
      const receiptHtml = buildReceiptPrintHtml(visit, updated, 'a5');
      expect(receiptHtml).not.toContain('Scan to Pay');
      expect(receiptHtml).toContain('UPI: citylab@okicici');
      expect(receiptHtml).toContain('HDFC0001234');
      expect(receiptHtml).toContain('50200012345678');
      expect(receiptHtml).toContain('Net Banking / NEFT / IMPS');
      expect(receiptHtml).toContain('Paid (Net Banking)');
      expect(receiptHtml).not.toContain(`/?t=${visit.reportToken}`);

      // 4) QR Portal PDF honors qrShowWatermark independently + headerless omits 36mm gap + all QR feature toggles work
      const qrSettings = repo.updateSettings({
        watermarkMode: 'off',
        watermarkText: 'CONFIDENTIAL QR',
        qrIncludeHeader: false,
        qrShowSignature: true,
        qrShowWatermark: true,
        qrShowBarcode: false,
        qrShowPatientQr: false,
        qrShowTimes: false,
        qrShowTestMethod: true,
        qrShowFooter: false,
      });
      const qrHtml = buildQrPortalReportHtml(visit, qrSettings);
      expect(qrHtml).toContain('CONFIDENTIAL QR'); // Works even when master watermarkMode === 'off'
      expect(qrHtml).not.toContain('margin: 36mm'); // Headerless digital PDF NEVER leaves 36mm stationery gap!
      expect(qrHtml).not.toContain('Collected on');
      expect(qrHtml).not.toContain('End of Report');

      // 5) Uploaded Top Header Banner + Left Doctor + Right D.M.L.T. + Two-sided Bottom Legal Footer
      const styledSettings = repo.updateSettings({
        bannerDataUrl: 'data:image/png;base64,TOP_BANNER_IMG',
        doctorName: 'Dr. Manoj Garg',
        doctorQualification: 'MBBS, M.S. (Regd. No. KMC45011)',
        dualSignatureEnabled: true,
        techName: 'D.M.L.T.',
        footerText: 'This Report is Not Valid for Medico Legal Purpose.',
        footerRightText: 'All Subject To Tohana Jurisdiction only.',
        qrShowSignature: true,
        qrShowTechSignature: true,
        qrShowFooter: true,
      });
      const blankLetterheadHtml = buildReportPrintHtml(visit, styledSettings, {
        layout: 'separate',
        letterhead: true,
        showSignature: true,
      });
      expect(blankLetterheadHtml).toContain('TOP_BANNER_IMG');
      expect(blankLetterheadHtml).toContain('Dr. Manoj Garg');
      expect(blankLetterheadHtml).toContain('D.M.L.T.');
      expect(blankLetterheadHtml).toContain('This Report is Not Valid for Medico Legal Purpose.');
      expect(blankLetterheadHtml).toContain('All Subject To Tohana Jurisdiction only.');

      // Independent QR Doctor / D.M.L.T. toggles
      const qrTechOnlyHtml = buildQrPortalReportHtml(visit, {
        ...styledSettings,
        qrShowSignature: false,
        qrShowTechSignature: true,
      });
      expect(qrTechOnlyHtml).not.toContain('Dr. Manoj Garg');
      expect(qrTechOnlyHtml).toContain('D.M.L.T.');
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('uses branded report-x-lab.web.app for QR portal and ships in-page QR camera scanner + reload recovery', () => {
    expect(QR_PORTAL_BASE_URL).toBe('https://report-x-lab.web.app');
    expect(AUTH_PORTAL_BASE_URL).toBe('https://report-x-77e45.web.app');

    const portalHtml = fs.readFileSync(path.resolve(__dirname, '../firebase-hosting/index.html'), 'utf8');
    expect(portalHtml).toContain('Open Camera &amp; Scan QR');
    expect(portalHtml).toContain('BarcodeDetector');
    expect(portalHtml).toContain('rx_last_report_token');
    expect(portalHtml).toContain('Scan QR Code');
  });
});
