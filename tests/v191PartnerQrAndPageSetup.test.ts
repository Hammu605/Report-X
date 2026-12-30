import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { buildDesignedInvoiceAssets } from '../src/lib/partnerPortalService';
import type { LabSettings } from '../src/shared/types';

const require = createRequire(import.meta.url);
const qrMod = require('../firebase-hosting/partner-qr.js') as {
  renderQrSvg: (payload: string, size?: number) => string;
  computeVersionInfoBits: (ver: number) => number;
};
const styleMod = require('../firebase-hosting/partner-report-style.js') as {
  buildReportShareUrl: (opts: Record<string, unknown>) => string;
  parsePageSetupFromParams: (sp: URLSearchParams) => Record<string, unknown>;
  applyReportStyleAndQr: (baseHtml: string, opts: Record<string, unknown>) => string;
};

function makeSettings(): LabSettings {
  return {
    id: 'default',
    labName: 'Krishna Lab',
    tagline: '',
    address: 'Tohana',
    phones: '9876543210',
    email: '',
    website: '',
    nablNumber: '',
    footerText: 'End',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    doctorName: 'Dr. Harman',
    doctorQualification: 'MD Pathology',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: 'DMLT',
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
    fontSizePt: 10.5,
    rowDensity: 'normal',
    headerStyle: 'classic_split',
    accentColor: '#1e4fc2',
    showQrCode: true,
    showBarcode: true,
    showTestMethod: false,
    showPageNumbers: true,
    showCollectedReportedTimes: true,
    showDraftWatermark: false,
    receiptFormatDefault: 'a5',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 45001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    invoiceHeaderJson: JSON.stringify({
      logoImageDataUrl: '',
      logoSide: 'left',
      headerHeightCm: 2.5,
      headerPaddingMm: 3,
      pageTopMarginMm: 5,
      pageBottomMarginMm: 4,
      pageLeftMarginMm: 7,
      pageRightMarginMm: 7,
      headerTexts: [{ text: 'EXACT LAB INVOICE HEADER', fontSizePx: 20, bold: true, italic: false, underline: false, align: 'center', color: '#0f172a' }],
      footerTexts: [
        { text: 'Not valid for medico-legal', fontSizePx: 10, bold: false, italic: false, underline: false, align: 'left', color: '#0f172a' },
        { text: '24x7 Service', fontSizePx: 10, bold: true, italic: false, underline: false, align: 'right', color: '#0f172a' },
      ],
    }),
    updatedAt: '2026-12-30T01:00:00.000Z',
  };
}

describe('v1.9.1 Partner Portal Live QR, Removed Lab Letterhead, Exact Invoice (Designed) & Page Setup', () => {
  it('encodes valid QR SVGs across Versions 1-10-L (up to 271 bytes) and exact ISO V7 BCH bits', () => {
    expect(qrMod.computeVersionInfoBits(7)).toBe(0x07c94);
    expect(qrMod.computeVersionInfoBits(8)).toBe(0x085bc);

    const shortSvg = qrMod.renderQrSvg('https://report-x-lab.web.app/?t=AbCd12345678', 82);
    expect(shortSvg).toContain('viewBox="0 0 37 37"'); // V3 (29 + 8)

    const partnerUrl = 'https://report-x-lab.web.app/?t=AbCd12345678&p=RXP-ABCDE-123456&lh=0&m=38,22,10,12&fs=12&ls=1.4&ff=g&rf=0';
    expect(partnerUrl.length).toBeGreaterThan(78);
    const partnerSvg = qrMod.renderQrSvg(partnerUrl, 82);
    expect(partnerSvg).toContain('viewBox="0 0 45 45"'); // V5 (37 + 8) for 105-byte payload

    const maxUrl = `https://report-x-lab.web.app/?t=${'A'.repeat(239)}`;
    expect(maxUrl.length).toBe(271);
    const maxSvg = qrMod.renderQrSvg(maxUrl, 82);
    expect(maxSvg).toContain('viewBox="0 0 65 65"'); // V10 (57 + 8)
  });

  it('builds compact QR URLs, parses Page Setup params, injects exact Invoice (Designed), and live-refreshes QR SVG', () => {
    const shareDefault = styleMod.buildReportShareUrl({
      origin: 'https://report-x-lab.web.app',
      token: 'tok123456789',
      partnerCode: 'RXP-LAB01-PART01',
      mode: 'partner',
      templateIndex: 1,
      pageSetup: { topMm: 38, bottomMm: 22, leftMm: 8, rightMm: 8, fontSizePx: 11, lineSpacing: 1.35, fontFamily: 'Arial, Helvetica, sans-serif' },
      defaults: { topMm: 38, bottomMm: 22, leftMm: 8, rightMm: 8, fontSizePx: 11, lineSpacing: 1.35 },
    });
    expect(shareDefault).toBe('https://report-x-lab.web.app/?t=tok123456789&p=RXP-LAB01-PART01&lh=1');

    const shareCustom = styleMod.buildReportShareUrl({
      origin: 'https://report-x-lab.web.app',
      token: 'tok123456789',
      partnerCode: 'RXP-LAB01-PART01',
      mode: 'partner',
      templateIndex: 0,
      pageSetup: { topMm: 45, bottomMm: 18, leftMm: 10, rightMm: 12, fontSizePx: 13, lineSpacing: 1.5, fontFamily: "Georgia, 'Times New Roman', serif", showReferer: false, showTimes: false },
      defaults: { topMm: 35, bottomMm: 20, leftMm: 8, rightMm: 8, fontSizePx: 11, lineSpacing: 1.35 },
    });
    expect(shareCustom).toContain('m=45,18,10,12');
    expect(shareCustom).toContain('fs=13');
    expect(shareCustom).toContain('ls=1.5');
    expect(shareCustom).toContain('ff=g');
    expect(shareCustom).toContain('rf=0');
    expect(shareCustom).toContain('tm=0');

    const parsed = styleMod.parsePageSetupFromParams(new URL(shareCustom).searchParams);
    expect(parsed.topMm).toBe(45);
    expect(parsed.fontSizePx).toBe(13);
    expect(parsed.showReferer).toBe(false);
    expect(parsed.showTimes).toBe(false);

    const legacyBaseHtml =
      '<!doctype html><html><head></head><body>' +
      '<img class="rx-lh-ref-bg" src="data:image/png;base64,OLD_LAB_LH" />' +
      '<div class="sheet"><div class="visit-block"><table><thead class="rx-repeat-head"><tr><td class="lh-print-cell">' +
      '<div><table><tr class="rx-meta-referer"><td>Refer By</td><td>: City</td></tr></table>' +
      '<div class="rx-qr-wrap"><div><svg width="82" height="82"><rect id="OLD_QR"/></svg></div></div>' +
      '</div></td></tr></thead><tbody><tr><td>HB: 14</td></tr></tbody></table></div></div></body></html>';

    // 1) Partner letterhead mode replaces background, applies custom margins, hides Refer By, and regenerates QR SVG
    const partnerStyled = styleMod.applyReportStyleAndQr(legacyBaseHtml, {
      mode: 'partner',
      partner: { letterheadEnabled: true, letterheadHeaderCm: 3.5, letterheadFooterCm: 2.0 },
      template: { id: 'p-1', name: 'Partner Main', dataUrl: 'data:image/png;base64,PARTNER_IMG', topMarginMm: 35, bottomMarginMm: 20, leftMarginMm: 8, rightMarginMm: 8 },
      pageSetup: parsed,
      qrUrl: shareCustom,
      keepBgInPrint: true,
      renderQrSvg: qrMod.renderQrSvg,
    });
    expect(partnerStyled).toContain('PARTNER_IMG');
    expect(partnerStyled).not.toContain('OLD_LAB_LH');
    expect(partnerStyled).toContain('padding:45mm 12mm 18mm 10mm !important;');
    expect(partnerStyled).not.toContain('OLD_QR');
    expect(partnerStyled).toContain('.rx-meta-referer{display:none !important;}');

    // 2) Invoice (Designed) mode injects lab's EXACT designed header, 2-col parallel footer, signature & margins
    const assets = buildDesignedInvoiceAssets(makeSettings());
    expect(assets.designedHeaderHtml).toContain('EXACT LAB INVOICE HEADER');
    expect(assets.designedFooterHtml).toContain('Not valid for medico-legal');
    expect(assets.designedFooterHtml).toContain('grid-template-columns:1fr 1fr');
    expect(assets.designedSignatureHtml).toContain('Dr. Harman');
    expect(assets.designedMargins).toEqual({ topMm: 5, bottomMm: 4, leftMm: 7, rightMm: 7 });

    const designedStyled = styleMod.applyReportStyleAndQr(legacyBaseHtml, {
      mode: 'designed',
      designedAssets: assets,
      pageSetup: { showHeader: true, showFooter: true, showSignature: true },
      qrUrl: 'https://report-x-lab.web.app/?t=tok123456789&p=RXP-LAB01-PART01&lh=designed&s=1',
      renderQrSvg: qrMod.renderQrSvg,
    });
    expect(designedStyled).not.toContain('OLD_LAB_LH');
    expect(designedStyled).toContain('EXACT LAB INVOICE HEADER');
    expect(designedStyled).toContain('Not valid for medico-legal');
    expect(designedStyled).toContain('Dr. Harman');
    expect(designedStyled).not.toContain('OLD_QR');
  });

  it('removes Lab Letterhead option from Partner Portal and includes live QR + Page Setup panel', () => {
    const root = path.resolve(__dirname, '..');
    const partnerHtml = fs.readFileSync(path.join(root, 'firebase-hosting/partner.html'), 'utf8');
    expect(partnerHtml).not.toContain('<option value="lab">Lab Letterhead</option>');
    expect(partnerHtml).toContain('/partner-qr.js');
    expect(partnerHtml).toContain('/partner-report-style.js');
    expect(partnerHtml).toContain('id="pageSetupToggleBtn"');
    expect(partnerHtml).toContain('id="partnerPageSetupPanel"');
    expect(partnerHtml).toContain('id="liveQrMini"');
    expect(partnerHtml).toContain('id="psTopMm"');
    expect(partnerHtml).toContain('id="psFontSizePx"');

    const indexHtml = fs.readFileSync(path.join(root, 'firebase-hosting/index.html'), 'utf8');
    expect(indexHtml).toContain('/partner-qr.js');
    expect(indexHtml).toContain('/partner-report-style.js');
    expect(indexHtml).toContain('rxPartnerReportStyle');
  });
});
