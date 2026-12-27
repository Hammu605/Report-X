import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { isoToLocalDateTimeInput, localInputToIsoString } from '../src/lib/format';
import { resolvePageConfig } from '../src/shared/templates/helpers';
import { buildReportPrintHtml } from '../src/shared/printTemplates';
import type { LabSettings, VisitDetail } from '../src/shared/types';

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 's1',
    labName: 'Report-X Diagnostic Laboratory',
    tagline: 'ACCURATE REPORTS | HEALTHIER TOMORROW',
    address: 'Main Market Road',
    phones: '+91 98765 43210',
    email: 'reports@reportxlab.com',
    website: '',
    nablNumber: '',
    footerText: 'Verified electronically',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    doctorName: 'D.M.L.T',
    doctorQualification: 'Consultant Pathologist',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: '',
    techQualification: '',
    techSignatureDataUrl: '',
    showSignatureDefault: true,
    letterheadDefault: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 8,
    marginBottomMm: 10,
    marginLeftMm: 12,
    marginRightMm: 12,
    letterheadTopMarginMm: 36,
    letterheadBottomMarginMm: 22,
    letterheadLeftMarginMm: 12,
    letterheadRightMarginMm: 12,
    fontFamily: 'Arial',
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
    headerHeightMm: 36,
    footerHeightMm: 22,
    sidePaddingMm: 10,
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
    qrIncludeHeader: true,
    qrShowSignature: true,
    qrShowWatermark: false,
    updatedAt: '2026-12-22T00:00:00Z',
    ...overrides,
  };
}

function makeVisit(overrides: Partial<VisitDetail> = {}): VisitDetail {
  return {
    id: 'v1',
    patientId: 'p1',
    invoiceNo: 'INV-1016',
    patientSnapshot: {
      uid: '45016',
      title: 'Mr.',
      fullName: 'harman',
      age: 52,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9463374190',
      email: '',
      address: '',
      careOf: '',
    },
    refererName: 'SELF',
    doctorName: '',
    partnerPriceApplied: false,
    isHomeCollection: false,
    collectionSlot: '',
    collectionAddress: '',
    subtotal: 500,
    discount: 0,
    total: 500,
    paidAmount: 500,
    balance: 0,
    visitDate: '2026-10-05T11:20:00',
    reportToken: 'tok-v17-1234',
    printMode: 'back_to_back',
    status: 'completed',
    billingItems: [
      { id: 'b1', visitId: 'v1', itemType: 'group', refId: 'g1', code: 'LFT', name: 'Liver Function Test', unitPrice: 500, itemDiscount: 0, netAmount: 500 },
    ],
    payments: [],
    previousVisits: [],
    createdAt: '2026-10-05T11:20:00',
    updatedAt: '2026-10-05T11:20:00',
    visitTests: [
      {
        id: 'vt1',
        visitId: 'v1',
        billingItemId: 'b1',
        groupId: 'g1',
        groupCode: 'LFT',
        groupName: 'Liver Function Test',
        mrp: 500,
        reportType: 'PARAMETERS',
        plainTextContent: '',
        category: 'Biochemistry',
        sampleType: 'Serum',
        status: 'completed',
        approved: true,
        approvedBy: 'D.M.L.T',
        approvedAt: '2026-10-05T14:30:00',
        sampleCollected: true,
        sampleCollectedAt: '2026-10-05T11:45:00',
        collectedBy: '',
        completedAt: '2026-10-05T14:30:00',
        startOnNewPage: false,
        remarks: '',
        results: [
          {
            id: 'r1',
            visitTestId: 'vt1',
            parameterId: 'p1',
            parameterCode: 'BIL_T',
            parameterName: 'Bilirubin Total',
            sectionHeading: 'BILIRUBIN',
            unit: 'mg/dL',
            inputType: 'numeric',
            options: [],
            formula: '',
            value: '0.8',
            flag: 'normal',
            refDisplay: '0.2 - 1.2',
            refLow: 0.2,
            refHigh: 1.2,
            note: '',
            sortOrder: 1,
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe('v1.7 Blank-Paper Margins, Bottom Signature, QR Settings, Past/Future Dates & Keyboard Nav', () => {
  it('removes 36mm top stationery gap on Blank Paper (With Letterhead) while keeping it Without Letterhead, and anchors D.M.L.T to bottom', () => {
    const settings = makeSettings({
      headerHeightMm: 36,
      footerHeightMm: 22,
      marginTopMm: 8,
      marginBottomMm: 10,
      fullPageImageDataUrl: '',
    });

    const blankCfg = resolvePageConfig(settings, true);
    expect(blankCfg.hasFullPageLetterhead).toBe(false);
    expect(blankCfg.marginTopMm).toBe(8);
    expect(blankCfg.marginBottomMm).toBe(10);

    const prePrintedCfg = resolvePageConfig(settings, false);
    expect(prePrintedCfg.marginTopMm).toBe(36);
    expect(prePrintedCfg.marginBottomMm).toBe(22);

    const blankHtml = buildReportPrintHtml(makeVisit(), settings, {
      layout: 'separate',
      letterhead: true,
      showSignature: true,
    });
    expect(blankHtml).toContain('margin: 8mm 10mm 10mm 10mm');
    expect(blankHtml).toContain(`min-height:${blankCfg.innerHeightMm}mm`);
    expect(blankHtml).toContain('margin-top:auto');
    expect(blankHtml).toContain('D.M.L.T');

    const prePrintedHtml = buildReportPrintHtml(makeVisit(), settings, {
      layout: 'separate',
      letterhead: false,
      showSignature: true,
    });
    expect(prePrintedHtml).toContain('margin: 36mm 10mm 22mm 10mm');
    // When Signature ON in No Letterhead mode, anchor signatures cleanly to page bottom
    expect(prePrintedHtml).toContain('margin-top:auto');

    const prePrintedNoSigHtml = buildReportPrintHtml(makeVisit(), settings, {
      layout: 'separate',
      letterhead: false,
      showSignature: false,
    });
    expect(prePrintedNoSigHtml).not.toContain('margin-top:auto');
  });

  it('derives PrintPreview watermark from master settings without toolbar toggle and wires ArrowUp/ArrowDown/Enter in FillReportPage', () => {
    const previewModalSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/PrintPreviewModal.tsx'),
      'utf8',
    );
    expect(previewModalSrc).toContain('isMasterWatermarkEnabled(activeSettings)');
    expect(previewModalSrc).not.toContain('Watermark:');

    const fillReportSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/pages/FillReportPage.tsx'),
      'utf8',
    );
    expect(fillReportSrc).toContain("e.key === 'ArrowDown' || e.key === 'ArrowUp'");
    expect(fillReportSrc).toContain("e.key === 'Enter'");
    expect(fillReportSrc).toContain('data-result-input');
  });

  it('persists QR scanner preferences and supports past & future Booked/Collected/Reported dates end-to-end', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v17-dates-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);

      const savedSettings = repo.updateSettings({
        qrIncludeHeader: false,
        qrShowSignature: false,
        qrShowTechSignature: false,
        qrShowWatermark: true,
      });
      expect(savedSettings.qrIncludeHeader).toBe(false);
      expect(savedSettings.qrShowSignature).toBe(false);
      expect(savedSettings.qrShowTechSignature).toBe(false);
      expect(savedSettings.qrShowWatermark).toBe(true);
      expect(repo.getSettings().qrIncludeHeader).toBe(false);

      const groups = repo.listTestGroups();
      const targetGroup = groups.find((g) => g.parameters.length > 0) ?? groups[0];
      expect(targetGroup).toBeTruthy();

      const pastVisitDate = '2026-10-05T09:15:00';
      const pastCollectedDate = '2026-10-05T10:30:00';
      const pastReportedDate = '2026-10-06T14:45:00';

      const visit = repo.registerVisit({
        patient: {
          title: 'Mr.',
          fullName: 'Backdated Patient',
          age: 40,
          ageUnit: 'Years',
          gender: 'Male',
          mobile: '9876500001',
          email: '',
          address: '',
          careOf: '',
        },
        partnerPriceApplied: false,
        visitDate: pastVisitDate,
        items: [{ kind: 'group', id: targetGroup.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
      });
      expect(visit.visitDate).toBe(pastVisitDate);

      repo.markSamplesCollected([visit.visitTests[0].id], pastCollectedDate, 'Phlebo A');
      const afterResults = repo.saveVisitResults(
        visit.id,
        [
          {
            visitTestId: visit.visitTests[0].id,
            status: 'completed',
            results: visit.visitTests[0].results.map((r, i) => ({
              resultId: r.id,
              value: i === 0 ? '12.5' : '1',
            })),
          },
        ],
        true,
        pastReportedDate,
      );

      expect(afterResults.visitDate).toBe(pastVisitDate);
      expect(afterResults.visitTests[0].sampleCollectedAt).toBe(pastCollectedDate);
      expect(afterResults.visitTests[0].completedAt).toBe(pastReportedDate);

      const pastHtml = buildReportPrintHtml(afterResults, repo.getSettings(), {
        layout: 'separate',
        letterhead: true,
        showSignature: true,
      });
      expect(pastHtml).toContain('05 Oct 2026');
      expect(pastHtml).toContain('06 Oct 2026');

      // Update to Future Dates via updateVisitDetails
      const futureVisitDate = '2027-01-15T08:00:00';
      const futureCollectedDate = '2027-01-15T09:30:00';
      const futureReportedDate = '2027-01-16T18:10:00';
      const updatedFuture = repo.updateVisitDetails(visit.id, {
        visitDate: futureVisitDate,
        sampleCollectedAt: futureCollectedDate,
        completedAt: futureReportedDate,
      });

      expect(updatedFuture.visitDate).toBe(futureVisitDate);
      expect(updatedFuture.visitTests[0].sampleCollectedAt).toBe(futureCollectedDate);
      expect(updatedFuture.visitTests[0].completedAt).toBe(futureReportedDate);

      const futureHtml = buildReportPrintHtml(updatedFuture, repo.getSettings(), {
        layout: 'separate',
        letterhead: true,
        showSignature: true,
      });
      expect(futureHtml).toContain('15 Jan 2027');
      expect(futureHtml).toContain('16 Jan 2027');

      expect(isoToLocalDateTimeInput('2027-01-15T08:00:00')).toBe('2027-01-15T08:00');
      expect(localInputToIsoString('2027-01-15T08:00')).toBe('2027-01-15T08:00:00');
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
