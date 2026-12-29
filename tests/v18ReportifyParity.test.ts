import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSequentialBarcodeSheetHtml } from '../src/components/settings/BarcodeGeneratorSection';
import { buildWhatsAppReportMessage } from '../src/lib/clinicalHelpers';
import { testGroupToSyncBundle } from '../src/lib/globalCatalogueService';
import {
  DEFAULT_BARCODE_SHEET,
  formatRupeesInWords,
  getRefererPricingConfig,
  getRefererRecoveryRemainingDays,
  isRefererRecoveryExpired,
  PARTNER_RECOVERY_DAYS,
  parseBarcodeSheetDefaults,
  parseShareMessageTemplates,
  resolvePartnerLinePrice,
} from '../src/shared/partnerPricing';
import { buildQrPortalReportHtml, buildReceiptPrintHtml, buildReportPrintHtml } from '../src/shared/printTemplates';
import { isContributorEmail } from '../src/shared/subscriptionHelpers';
import type { LabSettings, VisitDetail } from '../src/shared/types';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';

function makeBaseSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 'default',
    labName: 'Krishna Computerized Laboratory',
    tagline: 'Fully Computerised Diagnostic Laboratory',
    address: 'Medical Enclave, Chandigarh Road, Tohana',
    phones: '93153-35197',
    email: 'reports@krishnalab.com',
    website: '',
    nablNumber: 'NABL-999',
    footerText: 'This Report is Not Valid for Medico Legal Purpose.',
    footerRightText: 'All Subject To Tohana Jurisdiction only.',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    watermarkMode: 'off',
    doctorName: 'Dr. Manoj Garg',
    doctorQualification: 'MBBS, M.S.\n(Regd. No. KMC45011)',
    signatureDataUrl: 'data:image/png;base64,DOC_SIG',
    dualSignatureEnabled: false,
    techName: 'D.M.L.T.',
    techQualification: 'Lab Technologist',
    techSignatureDataUrl: '',
    showSignatureDefault: true,
    letterheadDefault: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 8,
    marginBottomMm: 10,
    marginLeftMm: 10,
    marginRightMm: 10,
    letterheadTopMarginMm: 35,
    letterheadBottomMarginMm: 20,
    letterheadLeftMarginMm: 10,
    letterheadRightMarginMm: 10,
    fontFamily: 'Arial',
    fontSizePt: 10,
    rowDensity: 'normal',
    headerStyle: 'classic_split',
    accentColor: '#1e4fc2',
    showQrCode: true,
    showBarcode: true,
    showTestMethod: true,
    showPageNumbers: true,
    showCollectedReportedTimes: true,
    showDraftWatermark: true,
    signatureOnLetterhead: true,
    doctorNameOnLetterhead: true,
    signatureOnPlain: false,
    doctorNameOnPlain: false,
    signatoriesJson: '[]',
    invoiceHeaderJson: '',
    receiptFormatDefault: 'a5',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 1001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    printLayoutDefault: 'separate',
    showDepartmentHeader: true,
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('v1.8 Reportify Pro full parity & Contributor Global Test pipeline', () => {
  it('computes 3-mode partner pricing (Standard MRP, % Off MRP, Fixed Partner Rate) and Rupees in words', () => {
    expect(resolvePartnerLinePrice(300, 100, false, 50)).toEqual({
      unitPrice: 300,
      discountBadgeLabel: null,
      pricingMode: 'standard',
    });

    expect(resolvePartnerLinePrice(300, 100, true, 50)).toEqual({
      unitPrice: 150,
      discountBadgeLabel: '50% off',
      pricingMode: 'percent_off',
    });

    expect(resolvePartnerLinePrice(300, 100, true, 0)).toEqual({
      unitPrice: 100,
      discountBadgeLabel: 'Partner Rate',
      pricingMode: 'fixed_partner',
    });

    expect(formatRupeesInWords(200)).toBe('Rupees Two Hundred Only');
    expect(formatRupeesInWords(1250)).toBe('Rupees One Thousand Two Hundred Fifty Only');
  });

  it('recognizes contributor Gmail emails (manjeetdhiman839 & manjeetdhiman840) only when verified', () => {
    expect(isContributorEmail('ManjeetDhiman839@gmail.com', true)).toBe(true);
    expect(isContributorEmail('Manjeetdhiman840@gmail.Com', true)).toBe(true);
    expect(isContributorEmail('manjeetdhiman839@gmail.com', false)).toBe(false);
    expect(isContributorEmail('otherlab@gmail.com', true)).toBe(false);
  });

  it('persists Referer partner/letterhead/visibility config, unitPriceOverride, test reordering, inline edits & global sync in SQLite', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v18-parity-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);

      // 1) Upsert extended Referer partner
      const partner = repo.upsertReferer({
        name: 'Shalini Collection Center',
        refererType: 'Collection Center',
        phone: '9876543210',
        email: 'shalini@partner.in',
        address: 'Chandigarh Road, Tohana',
        clinic: 'Shalini Maternity',
        commissionPercent: 15,
        notes: 'Partner Portal test clinic',
        showNameInReport: false,
        partnerPriceEnabled: true,
        partnerDiscountPercent: 25,
        letterheadEnabled: true,
        letterheadDataUrl: 'data:image/png;base64,PARTNER_LH_IMG',
        letterheadHeaderCm: 4.5,
        letterheadFooterCm: 2.5,
        partnerBookingEnabled: true,
        partnerLoginEnabled: true,
      });
      expect(partner.refererType).toBe('Collection Center');
      expect(partner.showNameInReport).toBe(false);
      expect(partner.partnerDiscountPercent).toBe(25);
      expect(partner.letterheadHeaderCm).toBe(4.5);
      expect(getRefererPricingConfig(partner)).toEqual({
        autoEnablePartnerPrice: true,
        discountPercent: 25,
      });

      // 2) Register visit with 2 tests + inline unitPriceOverride on first item
      const groups = repo.listTestGroups().slice(0, 2);
      expect(groups.length).toBe(2);

      const visit = repo.registerVisit({
        patient: {
          title: 'Mrs.',
          fullName: 'Ramli Devi',
          age: 84,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '9812345678',
        },
        refererId: partner.id,
        partnerPriceApplied: true,
        items: [
          { kind: 'group', id: groups[0].id, itemDiscount: 0, unitPriceOverride: 199 },
          { kind: 'group', id: groups[1].id, itemDiscount: 0 },
        ],
        visitDiscount: 0,
        payments: [{ amount: 250, mode: 'UPI' }],
      });

      expect(visit.billingItems[0].unitPrice).toBe(199);
      const origOrder = visit.visitTests.map((t) => t.id);

      // 3) Reorder visitTests ('bottom' / 'up' / 'reset')
      const reordered = repo.reorderVisitTests(visit.id, origOrder[0], 'bottom');
      expect(reordered.visitTests.map((t) => t.id)).toEqual([origOrder[1], origOrder[0]]);

      const resetOrder = repo.reorderVisitTests(visit.id, null, 'reset');
      expect(resetOrder.visitTests.map((t) => t.id)).toEqual(origOrder);

      // 4) Inline Unit & Reference range override during Save Results
      const firstTest = resetOrder.visitTests[0];
      const firstParam = firstTest.results[0];
      if (firstParam) {
        const savedResults = repo.saveVisitResults(
          resetOrder.id,
          [
            {
              visitTestId: firstTest.id,
              remarks: 'Custom unit/range verified',
              status: 'completed',
              results: [
                {
                  resultId: firstParam.id,
                  value: '22',
                  unit: 'mg/L',
                  refDisplay: '5 - 15',
                },
              ],
            },
          ],
          false,
        );
        const updatedVt = savedResults.visitTests.find((t) => t.id === firstTest.id)!;
        const updatedRes = updatedVt.results.find((r) => r.id === firstParam.id)!;
        expect(updatedRes.unit).toBe('mg/L');
        expect(updatedRes.refDisplay).toBe('5 - 15');
        expect(updatedRes.flag).toBe('high');
      }

      // 5) Global Catalogue apply preserves existing local MRP/Partner prices
      const customGrp = repo.upsertTestGroup({
        id: groups[0].id,
        code: groups[0].code,
        name: groups[0].name,
        category: groups[0].category,
        mrp: 777,
        partnerPrice: 555,
        sampleType: groups[0].sampleType,
        defaultMethod: groups[0].defaultMethod,
        active: true,
        parameters: groups[0].parameters,
      });
      const nowIso = new Date(Date.now() + 5000).toISOString();
      const existingBundle = {
        ...testGroupToSyncBundle({
          ...customGrp,
          name: `${customGrp.name} Updated`,
          mrp: 999,
          partnerPrice: 888,
        }),
        updatedAt: nowIso,
      };
      const globalResult = repo.applyGlobalCatalogueTests([
        existingBundle,
        {
          id: 'global-new-99',
          code: 'GLOB-AMH',
          name: 'Anti-Mullerian Hormone (AMH)',
          nameOnReport: 'AMH',
          reportType: 'PARAMETERS',
          defaultPlainText: '',
          category: 'ENDOCRINOLOGY',
          mrp: 1800,
          partnerPrice: 900,
          sampleType: 'Serum',
          defaultMethod: 'CLIA',
          defaultRemarks: '',
          active: true,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          parameters: [],
        },
      ]);
      expect(globalResult.appliedCount).toBe(2);
      const afterGroups = repo.listTestGroups();
      const preservedExisting = afterGroups.find((g) => g.code === customGrp.code)!;
      expect(preservedExisting.mrp).toBe(777); // Local pricing preserved!
      expect(preservedExisting.name).toBe(`${customGrp.name} Updated`);
      expect(afterGroups.some((g) => g.code === 'GLOB-AMH')).toBe(true);
    } finally {
      store.close();
    }
  });

  it('renders department headers, merged table headers, hidden referer names, 4 partner letterhead modes & scaled invoice logos', () => {
    const settings = makeBaseSettings({
      signatoriesJson: JSON.stringify([
        {
          signatureImageDataUrl: 'data:image/png;base64,SIG_MAIN',
          title: 'Dr. Manoj Garg',
          subTitle: 'MBBS, M.S.\n(Regd. No. KMC45011)',
        },
        {
          signatureImageDataUrl: '',
          title: 'D.M.L.T.',
          subTitle: 'Lab Technologist',
        },
      ]),
      invoiceHeaderJson: JSON.stringify({
        logoImageDataUrl: 'data:image/png;base64,BIG_LOGO',
        logoSide: 'left',
        headerHeightCm: 4,
        headerPaddingMm: 4,
        headerTexts: [
          {
            text: 'KRISHNA LABORATORY',
            fontSizePx: 60,
            fontFamily: 'Georgia',
            bold: true,
            italic: false,
            underline: false,
            align: 'center',
            color: '#1e4fc2',
          },
        ],
      }),
    });

    const sampleVisit: VisitDetail = {
      id: 'v-18',
      patientId: 'p-18',
      patientSnapshot: {
        uid: '45009',
        title: 'Mrs.',
        fullName: 'Sunita Rani',
        age: 38,
        ageUnit: 'Years',
        gender: 'Female',
        mobile: '9999900000',
        email: '',
        address: 'Tohana',
        careOf: '',
      },
      visitDate: '2026-12-26T10:30:00',
      refererId: 'ref-1',
      refererName: 'Secret Partner Lab',
      doctorName: '',
      partnerPriceApplied: false,
      isHomeCollection: false,
      collectionSlot: '',
      collectionAddress: '',
      subtotal: 400,
      discount: 0,
      total: 400,
      paidAmount: 200,
      balance: 200,
      invoiceNo: 'INV-45009',
      reportToken: 'tok_v18_report_token_123456789',
      printMode: 'back_to_back',
      status: 'completed',
      createdAt: '2026-12-26T10:00:00',
      updatedAt: '2026-12-26T11:10:00',
      billingItems: [],
      payments: [
        {
          id: 'pay-1',
          visitId: 'v-18',
          amount: 200,
          mode: 'Cash',
          isRefund: false,
          paidAt: '2026-12-26T10:30:00',
          note: '',
        },
      ],
      previousVisits: [],
      visitTests: [
        {
          id: 'vt-1',
          visitId: 'v-18',
          groupId: 'g-1',
          billingItemId: 'bi-1',
          groupCode: 'HB',
          groupName: 'Hemoglobin',
          nameOnReport: 'Hemoglobin',
          category: 'HEMATOLOGY REPORT',
          sampleType: 'EDTA',
          defaultMethod: 'SLS',
          mrp: 200,
          status: 'completed',
          remarks: '',
          startOnNewPage: false,
          sampleCollected: true,
          sampleCollectedAt: '2026-12-26T10:00:00',
          completedAt: '2026-12-26T11:00:00',
          approved: true,
          results: [
            {
              id: 'r-1',
              visitTestId: 'vt-1',
              parameterId: 'pm-1',
              parameterCode: 'HB',
              parameterName: 'Hemoglobin',
              sectionHeading: '',
              unit: 'g/dL',
              value: '13.5',
              refDisplay: '12 - 16',
              flag: 'normal',
              note: '',
              sortOrder: 0,
              inputType: 'numeric',
              options: [],
              formula: '',
            },
          ],
        },
        {
          id: 'vt-2',
          visitId: 'v-18',
          groupId: 'g-2',
          billingItemId: 'bi-2',
          groupCode: 'FBS',
          groupName: 'Fasting Blood Sugar',
          nameOnReport: 'Fasting Blood Sugar',
          category: 'BIOCHEMISTRY REPORT',
          sampleType: 'Fluoride',
          defaultMethod: 'GOD-POD',
          mrp: 200,
          status: 'completed',
          remarks: '',
          startOnNewPage: false,
          sampleCollected: true,
          sampleCollectedAt: '2026-12-26T10:00:00',
          completedAt: '2026-12-26T11:10:00',
          approved: true,
          results: [
            {
              id: 'r-2',
              visitTestId: 'vt-2',
              parameterId: 'pm-2',
              parameterCode: 'FBS',
              parameterName: 'Glucose (Fasting)',
              sectionHeading: '',
              unit: 'mg/dL',
              value: '96',
              refDisplay: '70 - 110',
              flag: 'normal',
              note: '',
              sortOrder: 0,
              inputType: 'numeric',
              options: [],
              formula: '',
            },
          ],
        },
      ],
    };

    const mergedHtml = buildReportPrintHtml(sampleVisit, settings, {
      letterhead: true,
      letterheadMode: 'partner',
      customLetterheadDataUrl: 'data:image/png;base64,PARTNER_LH_TOP',
      customHeaderHeightMm: 45,
      customFooterHeightMm: 25,
      showSignature: true,
      layout: 'back_to_back',
      hideRefererName: true,
      showDepartmentHeader: true,
    });

    expect(mergedHtml).toContain('HEMATOLOGY REPORT');
    expect(mergedHtml).toContain('BIOCHEMISTRY REPORT');
    expect(mergedHtml).toContain('PARTNER_LH_TOP');
    expect(mergedHtml).toContain('white-space:pre-line');
    expect(mergedHtml).not.toContain('Secret Partner Lab');
    // Unified table bar appears ONCE on shared back-to-back page
    expect(mergedHtml.match(/<th[^>]*>Test Name<\/th>/g)?.length).toBe(1);

    const receiptHtml = buildReceiptPrintHtml(sampleVisit, settings, 'a5');
    expect(receiptHtml).toContain('Rupees Two Hundred Only');
    expect(receiptHtml).toContain('font-family:Georgia');
    expect(receiptHtml).toContain('font-size:60px');
    expect(receiptHtml).toContain('max-height:136px');
  });

  it('builds custom Share Message templates, sequential Barcode A4 sheets, and ships valid Firestore partner rules', () => {
    const shareJson = JSON.stringify({
      whatsappReport: 'Hi {patientName} (#{uid}), download {labName} report for {tests}: {reportUrl}',
    });
    const parsedShare = parseShareMessageTemplates(shareJson);
    expect(parsedShare.whatsappReport).toContain('{reportUrl}');

    const msg = buildWhatsAppReportMessage(
      { title: 'Mr.', fullName: 'Vikram', uid: '45010', invoiceNo: 'INV-10' },
      'Apollo Lab',
      shareJson,
      { reportToken: 'tokABC123', tests: 'CBC' },
    );
    expect(msg).toContain('Hi Mr. Vikram (#45010)');
    expect(msg).toContain('tokABC123');

    expect(DEFAULT_BARCODE_SHEET.preset).toBe('2x5');
    const cfg = parseBarcodeSheetDefaults(JSON.stringify({ preset: '3x7', rows: 7, cols: 3 }), 'Krishna Lab');
    const barcodeHtml = buildSequentialBarcodeSheetHtml(100001, 100005, cfg);
    expect(barcodeHtml).toContain('100001');
    expect(barcodeHtml).toContain('100005');
    expect(barcodeHtml).toContain('Krishna Lab');

    const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
    expect(rules).toContain('manjeetdhiman839@gmail.com');
    expect(rules).toContain('manjeetdhiman840@gmail.com');
    expect(rules).toContain('testSubmissions');
    expect(rules).toContain('globalTestCatalogue');
    expect(rules).toContain('partnerAccounts');
    expect(rules).toContain('partnerLoginIndex');
    expect(rules).toContain('partnerBookings');
    expect(rules).not.toContain('allow update, delete:');
  });

  it('fetches historical patient results, persists multi-file partner letterheads, and keeps partner portal viewer/auth contracts intact', async () => {
    const dir1 = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v184-a-'));
    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v184-b-'));
    const store1 = await SqliteStore.open(path.join(dir1, 'lab.sqlite'), path.join(dir1, 'bak'));
    const store2 = await SqliteStore.open(path.join(dir2, 'lab.sqlite'), path.join(dir2, 'bak'));
    try {
      const repo1 = new LabRepository(store1);
      const repo2 = new LabRepository(store2);

      // 1) Multi-file letterhead persistence + sync across stores
      const filesPayload = [
        {
          id: 'lh-1',
          name: 'City-Header.png',
          mimeType: 'image/png',
          dataUrl: 'data:image/png;base64,LH_PNG_1',
          addedAt: '2026-12-27T10:00:00.000Z',
        },
        {
          id: 'lh-2',
          name: 'City-Scan.pdf',
          mimeType: 'application/pdf',
          dataUrl: '',
          addedAt: '2026-12-27T10:01:00.000Z',
        },
      ];
      const savedRef = repo1.upsertReferer({
        name: 'City Diagnostic Partner',
        refererType: 'Custom Diagnostic Hub',
        phone: '9988776655',
        email: 'city@partner.in',
        clinic: 'City Center',
        commissionPercent: 10,
        notes: '',
        letterheadEnabled: true,
        letterheadDataUrl: 'data:image/png;base64,LH_PNG_1',
        letterheadFilesJson: JSON.stringify(filesPayload),
        letterheadHeaderCm: 4.0,
        letterheadFooterCm: 2.5,
        partnerLoginEnabled: true,
      });
      expect(savedRef.refererType).toBe('Custom Diagnostic Hub');
      expect(JSON.parse(savedRef.letterheadFilesJson ?? '[]')).toHaveLength(2);

      const bundle = repo1.exportDirtySyncBundle();
      repo2.applyRemoteSyncBundle(bundle);
      const restoredRef = repo2.listReferers().find((r) => r.id === savedRef.id);
      expect(restoredRef?.letterheadDataUrl).toBe('data:image/png;base64,LH_PNG_1');
      expect(JSON.parse(restoredRef?.letterheadFilesJson ?? '[]')).toHaveLength(2);

      // 2) Historical patient results lookup (excludes active visit)
      const groups = repo1.listTestGroups().filter((g) => g.parameters.length > 0);
      expect(groups.length).toBeGreaterThan(0);
      const grp = groups[0];
      const param = grp.parameters[0];

      const vOld = repo1.registerVisit({
        patient: {
          title: 'Mrs.',
          fullName: 'Harpreet Kaur',
          age: 42,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '9811122233',
        },
        visitDate: '2025-05-10T09:00:00.000Z',
        partnerPriceApplied: false,
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
      });
      repo1.saveVisitResults(
        vOld.id,
        [
          {
            visitTestId: vOld.visitTests[0].id,
            remarks: '',
            status: 'completed',
            results: [{ resultId: vOld.visitTests[0].results[0].id, value: '11.4', note: '' }],
          },
        ],
        true,
        '2025-05-10T11:00:00.000Z',
      );

      const vCurrent = repo1.registerVisit({
        existingPatientId: vOld.patientId,
        patient: {
          title: 'Mrs.',
          fullName: 'Harpreet Kaur',
          age: 43,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '9811122233',
        },
        visitDate: '2026-12-27T09:00:00.000Z',
        partnerPriceApplied: false,
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
      });
      repo1.saveVisitResults(
        vCurrent.id,
        [
          {
            visitTestId: vCurrent.visitTests[0].id,
            remarks: '',
            status: 'completed',
            results: [{ resultId: vCurrent.visitTests[0].results[0].id, value: '13.2', note: '' }],
          },
        ],
        true,
      );

      const historyMap = repo1.getPatientPreviousResults(vOld.patientId, vCurrent.id);
      expect(historyMap[param.id]).toBeDefined();
      expect(historyMap[param.id].length).toBe(1);
      expect(historyMap[param.id][0].value).toBe('11.4');
      expect(historyMap[param.id][0].visitId).toBe(vOld.id);

      // 3) Partner Portal HTML + Firestore rules contracts
      const partnerHtml = fs.readFileSync(path.resolve(__dirname, '../firebase-hosting/partner.html'), 'utf8');
      expect(partnerHtml).toContain("el('sideLabName').textContent = partner.partnerName");
      expect(partnerHtml).toContain('!pByCode.accessCodeHash ||');
      expect(partnerHtml).toContain('!idxDoc.passwordHash ||');
      expect(partnerHtml).toContain('forceLogoutWithReason');
      expect(partnerHtml).toContain('id="partnerLhSelect"');
      expect(partnerHtml).toContain('id="sigToggleBtn"');
      expect(partnerHtml).toContain('id="printBgBtn"');
      expect(partnerHtml).toContain('id="copyQrLinkBtn"');
      expect(partnerHtml).toContain('Invoice (Designed)');
      expect(partnerHtml).not.toContain('No Letterhead');
      expect(partnerHtml).toContain('data-zoom="100"');
      expect(partnerHtml).toContain('list="bTitleOptions"');
      expect(partnerHtml).toContain('printCleanViewerHtml');
      expect(partnerHtml).toContain('recoveryDeletedAt');

      const rules = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
      expect(rules).toContain('partnerLoginIndex');
      expect(rules).toContain('resource.data.labUid == request.auth.uid');

      // 4) 7-Day Partner Recovery Bin: soft-delete, history preservation, restore & auto-purge
      repo1.deleteReferer(savedRef.id);
      expect(repo1.listReferers().some((r) => r.id === savedRef.id)).toBe(false);
      const inBin = repo1.listDeletedReferers().find((r) => r.id === savedRef.id);
      expect(inBin).toBeDefined();
      expect(inBin?.email).toBe('city@partner.in');
      expect(inBin?.partnerLoginEnabled).toBe(true);
      expect(getRefererRecoveryRemainingDays(inBin?.deletedAt)).toBe(PARTNER_RECOVERY_DAYS);
      expect(isRefererRecoveryExpired(inBin?.deletedAt)).toBe(false);

      // Restore within 7 days brings everything back intact
      const restored = repo1.restoreReferer(savedRef.id);
      expect(restored.deletedAt).toBeNull();
      expect(restored.email).toBe('city@partner.in');
      expect(JSON.parse(restored.letterheadFilesJson ?? '[]')).toHaveLength(2);
      expect(repo1.listReferers().some((r) => r.id === savedRef.id)).toBe(true);

      // Delete again and simulate 8 days later -> auto-purged permanently while visit snapshot name stays
      repo1.registerVisit({
        patient: {
          title: 'Mr.',
          fullName: 'Rohan Lal',
          age: 29,
          ageUnit: 'Years',
          gender: 'Male',
          mobile: '9911002200',
        },
        refererId: savedRef.id,
        partnerPriceApplied: false,
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
      });
      repo1.deleteReferer(savedRef.id);
      const futureMs = Date.now() + 8 * 24 * 60 * 60 * 1000;
      const purged = repo1.purgeExpiredDeletedReferers(futureMs);
      expect(purged.some((p) => p.id === savedRef.id)).toBe(true);
      expect(repo1.listDeletedReferers().some((r) => r.id === savedRef.id)).toBe(false);
      const orphanVisits = repo1.listPatients({}).filter((v) => v.refererName === 'City Diagnostic Partner');
      expect(orphanVisits.length).toBeGreaterThan(0);

      // 5) pdfjs-dist installed in package.json for client-side PDF letterhead conversion
      const pkgJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'));
      expect(pkgJson.dependencies['pdfjs-dist']).toBeDefined();
    } finally {
      store1.close();
      store2.close();
    }
  });

  it('anchors No Letterhead signature at page bottom, hides duplicate DMLT on letterhead, renders Invoice logo on 80mm/58mm & syncs QR preview overrides', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v186-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);
      const grp = repo.listTestGroups().find((g) => g.parameters.length > 0)!;
      const v = repo.registerVisit({
        patient: {
          title: 'Mrs.',
          fullName: 'Anita Devi',
          age: 34,
          ageUnit: 'Years',
          gender: 'Female',
          mobile: '9876500111',
        },
        partnerPriceApplied: false,
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
      });
      repo.saveVisitResults(
        v.id,
        [
          {
            visitTestId: v.visitTests[0].id,
            remarks: '',
            status: 'completed',
            results: [{ resultId: v.visitTests[0].results[0].id, value: '12.5', note: '' }],
          },
        ],
        true,
      );
      const detail = repo.getPatientDetail(v.id);

      const settings = makeBaseSettings({
        signatureOnPlain: false,
        doctorNameOnPlain: false,
        signatoriesJson: JSON.stringify([
          {
            signatureImageDataUrl: 'data:image/png;base64,SIG_DOC',
            title: 'Dr. Manoj Garg',
            subTitle: 'MBBS, M.S.',
          },
          {
            signatureImageDataUrl: '',
            title: 'D.M.L.T.',
            subTitle: '',
            hideOnLetterhead: true,
          },
        ]),
        invoiceHeaderJson: JSON.stringify({
          logoImageDataUrl: 'data:image/png;base64,INV_THERMAL_LOGO',
          logoSide: 'left',
          headerHeightCm: 2.5,
          headerPaddingMm: 3,
          headerTexts: [{ text: 'KRISHNA LAB BILL', fontSizePx: 16, bold: true, italic: false, underline: false, align: 'left', color: '#0f172a' }],
        }),
      });

      // a) Lab Letterhead omits signatory marked hideOnLetterhead (no duplicate DMLT)
      const lhReport = buildReportPrintHtml(detail, settings, {
        letterhead: true,
        showSignature: true,
        layout: 'back_to_back',
      });
      expect(lhReport).toContain('Dr. Manoj Garg');
      expect(lhReport).not.toContain('D.M.L.T.');

      // b) No Letterhead + manual Signature ON anchors signature to bottom of A4 printable height
      const plainWithSig = buildReportPrintHtml(detail, settings, {
        letterhead: false,
        showSignature: true,
        allowManualPlainSignature: true,
        layout: 'back_to_back',
      });
      expect(plainWithSig).toContain('justify-content:space-between');
      expect(plainWithSig).toContain('min-height:');
      expect(plainWithSig).toContain('Dr. Manoj Garg');
      expect(plainWithSig).toContain('D.M.L.T.');

      // c) Invoice Logo renders on A5 AND thermal 80mm / 58mm receipts
      expect(buildReceiptPrintHtml(detail, settings, 'a5')).toContain('INV_THERMAL_LOGO');
      expect(buildReceiptPrintHtml(detail, settings, '80mm')).toContain('INV_THERMAL_LOGO');
      expect(buildReceiptPrintHtml(detail, settings, '58mm')).toContain('INV_THERMAL_LOGO');

      // d) QR HTML honors live Print Preview overrides (No Letterhead + Signature OFF)
      const qrLiveNoHeaderNoSig = buildQrPortalReportHtml(detail, settings, {
        letterhead: false,
        showSignature: false,
      });
      expect(qrLiveNoHeaderNoSig).not.toContain('class="rx-lab-header"');
      expect(qrLiveNoHeaderNoSig).not.toContain('class="rx-sig-block"');

      // e) PrintPreviewModal & PrintPageSetupTab UX contracts
      const previewSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/PrintPreviewModal.tsx'), 'utf8');
      expect(previewSrc).toContain('w-screen h-screen');
      expect(previewSrc).toContain('aria-label="Letterhead Mode"');
      expect(previewSrc).not.toContain('Partner Blank Margin');
      expect(previewSrc).not.toContain('Watermark:');
      expect(previewSrc).toContain('publishVisitQrReportFromPreview');

      const pageSetupTabSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/pageSetup/PrintPageSetupTab.tsx'), 'utf8');
      expect(pageSetupTabSrc).toContain('convertPdfLetterheadToImages');
      expect(pageSetupTabSrc).toContain('pickLetterheadFiles');
    } finally {
      store.close();
    }
  });

  it('v1.8.7: supports 3-mode Print Preview with Invoice (Designed) bottom lines, editable buffered margins, short 12-char tokens & complete website', async () => {
    const root = path.resolve(__dirname, '..');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v187-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);
      const grp = repo.listTestGroups()[0];
      const visit = repo.registerVisit({
        patient: { title: 'Mr.', fullName: 'Designed Test', age: 30, ageUnit: 'Years', gender: 'Male', mobile: '9876543210' },
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: false,
      });
      const detail = repo.getPatientDetail(visit.id);
      expect(detail.reportToken).toMatch(/^[A-Za-z0-9_-]{12}$/);

      const settings = makeBaseSettings({
        fullPageImageDataUrl: 'data:image/png;base64,PREPRINTED_PHOTO',
        signatureOnLetterhead: true,
        doctorNameOnLetterhead: true,
        signatoriesJson: JSON.stringify([
          { signatureImageDataUrl: 'data:image/png;base64,DOC_SIG', title: 'Dr. Harman', subTitle: 'MD Path' },
          { signatureImageDataUrl: '', title: 'D.M.L.T.', subTitle: 'Tech', hideOnLetterhead: true },
        ]),
        invoiceHeaderJson: JSON.stringify({
          logoImageDataUrl: 'data:image/png;base64,DESIGNED_LOGO',
          logoSide: 'left',
          headerHeightCm: 2.6,
          headerPaddingMm: 4,
          headerTexts: [{ text: 'HARMAN DIAGNOSTICS', fontSizePx: 20, bold: true, italic: false, underline: false, align: 'left', color: '#1e4fc2' }],
          footerHeightCm: 1.8,
          footerPaddingMm: 3,
          footerTexts: [{ text: 'Subject to Tohana Jurisdiction • 24x7 Lab', fontSizePx: 10, bold: true, italic: false, underline: false, align: 'center', color: '#0f172a' }],
        }),
      });

      // Designed A4 report omits pre-printed photo, renders custom header + bottom lines + ALL signatories (including hideOnLetterhead!)
      const designedHtml = buildReportPrintHtml(detail, settings, {
        letterhead: true,
        letterheadMode: 'designed',
        showSignature: true,
        layout: 'back_to_back',
      });
      expect(designedHtml).toContain('rx-designed-header');
      expect(designedHtml).toContain('rx-designed-footer');
      expect(designedHtml).toContain('HARMAN DIAGNOSTICS');
      expect(designedHtml).toContain('Subject to Tohana Jurisdiction');
      expect(designedHtml).toContain('DESIGNED_LOGO');
      expect(designedHtml).not.toContain('PREPRINTED_PHOTO');
      expect(designedHtml).toContain('Dr. Harman');
      expect(designedHtml).toContain('D.M.L.T.');

      // QR portal report honors letterheadMode: 'designed'
      const qrDesigned = buildQrPortalReportHtml(detail, settings, {
        letterhead: true,
        letterheadMode: 'designed',
        showSignature: true,
      });
      expect(qrDesigned).toContain('rx-designed-header');
      expect(qrDesigned).toContain('Subject to Tohana Jurisdiction');

      // Custom bottom lines render on A4, A5, 80mm, 58mm receipts
      for (const fmt of ['a4', 'a5', '80mm', '58mm'] as const) {
        expect(buildReceiptPrintHtml(detail, settings, fmt)).toContain('Subject to Tohana Jurisdiction');
      }

      // PrintPreviewModal v1.8.9: dynamic named reference letterheads + Invoice (Designed), NO "No Letterhead"
      const previewSrc = fs.readFileSync(path.join(root, 'src/components/PrintPreviewModal.tsx'), 'utf8');
      expect(previewSrc).toContain('letterheadTemplates.map');
      expect(previewSrc).toContain('<option value="designed">Invoice (Designed)</option>');
      expect(previewSrc).not.toContain('No Letterhead');
      expect(previewSrc).toContain("letterheadMode === 'designed'");
      expect(previewSrc).toContain('Copy Link');
      expect(previewSrc).toContain('handleShareWhatsApp');

      // PrintPageSetupTab v1.8.9: multiple named letterheads, blue margin shade, NumericMmInput, ScaledA4Frame, NO Plain/Info box
      const tabSrc = fs.readFileSync(path.join(root, 'src/components/pageSetup/PrintPageSetupTab.tsx'), 'utf8');
      expect(tabSrc).toContain('NumericMmInput');
      expect(tabSrc).toContain('ScaledA4Frame');
      expect(tabSrc).toContain('Add Letterhead');
      expect(tabSrc).toContain('bg-blue-500/25');
      expect(tabSrc).not.toContain('Blank Paper Margins');
      expect(tabSrc).not.toContain('Open Invoice &amp; Designed A4 Settings');
      expect(tabSrc).not.toContain('signatureOnLetterhead');

      // Short token regex + accountDeletionRequests Firestore rule
      const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
      expect(rulesSrc).toContain("^[A-Za-z0-9_-]{10,64}$");
      expect(rulesSrc).toContain('match /accountDeletionRequests/{uid}');
      expect(rulesSrc).toContain('verifiedViaPassword == true');

      // Complete Report-X Homepage, Auth bridge + T&C registration + Legal pages
      const indexHtml = fs.readFileSync(path.join(root, 'firebase-hosting/index.html'), 'utf8');
      expect(indexHtml).toContain('+91 75298 36605');
      expect(indexHtml).toContain('harman56605@gmail.com');
      expect(indexHtml).toContain('accounts:signInWithPassword');
      expect(indexHtml).toContain('accountDeletionRequests');
      expect(indexHtml).toContain('Training');
      expect(indexHtml).toContain('/partner');
      expect(indexHtml).toContain('/legal#terms');
      expect(indexHtml).toContain('^[A-Za-z0-9_-]{10,64}$');

      const authHtml = fs.readFileSync(path.join(root, 'firebase-hosting/auth.html'), 'utf8');
      expect(authHtml).toContain('http://127.0.0.1:');
      expect(authHtml).toContain('I accept the');
      expect(authHtml).toContain('Terms and Conditions');
      expect(authHtml).toContain('Privacy Policy');
      expect(authHtml).toContain('releases/latest');

      const legalHtml = fs.readFileSync(path.join(root, 'firebase-hosting/legal.html'), 'utf8');
      expect(legalHtml).toContain('Terms &amp; Conditions');
      expect(legalHtml).toContain('Privacy Policy');
      expect(legalHtml).toContain('Refund Policy');
      expect(legalHtml).toContain('+91 75298 36605');
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('v1.8.8: ships SEO files, live publicPricing sync, equal-height boxes, manual token link & full Web App config', () => {
    const root = path.resolve(__dirname, '..');
    const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    expect(rulesSrc).toContain('match /config/publicPricing');
    expect(rulesSrc).toContain('match /config/{docId}');

    const robotsTxt = fs.readFileSync(path.join(root, 'firebase-hosting/robots.txt'), 'utf8');
    expect(robotsTxt).toContain('Disallow: /*?t=');
    expect(robotsTxt).toContain('Sitemap: https://report-x-lab.web.app/sitemap.xml');
    expect(fs.existsSync(path.join(root, 'firebase-hosting/sitemap.xml'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'firebase-hosting/favicon.svg'))).toBe(true);

    const indexHtml = fs.readFileSync(path.join(root, 'firebase-hosting/index.html'), 'utf8');
    expect(indexHtml).toContain('Report X (Report-X)');
    expect(indexHtml).toContain('application/ld+json');
    expect(indexHtml).toContain('config/publicPricing');
    expect(indexHtml).toContain('syncLivePricing');
    expect(indexHtml).toContain('.split-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 22px; align-items: stretch; }');
    expect(indexHtml).toContain('/app/');
    expect(indexHtml).toContain('/auth?mode=token');

    const authHtml = fs.readFileSync(path.join(root, 'firebase-hosting/auth.html'), 'utf8');
    expect(authHtml).toContain('manualTokenToggleBtn');
    expect(authHtml).toContain('Copy Login Token for Report-X');
    expect(authHtml).toContain('/app/');

    const subSvcSrc = fs.readFileSync(path.join(root, 'src/lib/subscriptionService.ts'), 'utf8');
    expect(subSvcSrc).toContain("doc(db, 'config', 'publicPricing')");

    expect(fs.existsSync(path.join(root, 'vite.web.config.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/lib/webLabApi.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'electron/db/schema.ts'))).toBe(true);
  });

  it('v1.8.9: hides ref letterhead on paper print, keeps exact letterhead on QR scans, supports multi-letterhead margins & 2-col parallel bottom lines', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v189-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);
      const grp = repo.listTestGroups()[0];
      const visit = repo.registerVisit({
        patient: { title: 'Mr.', fullName: 'Parallel Footer', age: 28, ageUnit: 'Years', gender: 'Male', mobile: '9876543210' },
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: false,
      });
      const detail = repo.getPatientDetail(visit.id);
      const tplJson = JSON.stringify([
        { id: 'lh-1', name: 'Krishna Main', imageDataUrl: 'data:image/png;base64,LH_ONE', topMarginMm: 38, bottomMarginMm: 22, leftMarginMm: 9, rightMarginMm: 11 },
        { id: 'lh-2', name: 'Branch Tohana', imageDataUrl: 'data:image/png;base64,LH_TWO', topMarginMm: 28, bottomMarginMm: 16, leftMarginMm: 6, rightMarginMm: 12 },
      ]);
      const saved = repo.updateSettings({ letterheadTemplatesJson: tplJson });
      expect(saved.letterheadTemplatesJson).toBe(tplJson);

      const settings = makeBaseSettings({
        letterheadTemplatesJson: tplJson,
        invoiceHeaderJson: JSON.stringify({
          logoImageDataUrl: '',
          logoSide: 'left',
          headerHeightCm: 2.4,
          headerPaddingMm: 3,
          headerTexts: [{ text: 'HARMAN LAB', fontSizePx: 18, bold: true, italic: false, underline: false, align: 'left', color: '#0f172a' }],
          footerHeightCm: 0,
          footerPaddingMm: 1,
          pageTopMarginMm: 4,
          pageBottomMarginMm: 3,
          pageLeftMarginMm: 7,
          pageRightMarginMm: 7,
          footerTexts: [
            { text: 'Not valid for medico-legal', fontSizePx: 10, bold: false, italic: false, underline: false, align: 'left', color: '#0f172a' },
            { text: '24x7 Lab Service', fontSizePx: 10, bold: true, italic: false, underline: false, align: 'right', color: '#0f172a' },
            { text: 'Line 3 Left', fontSizePx: 9, bold: false, italic: false, underline: false, align: 'left', color: '#475569' },
            { text: 'Line 4 Right', fontSizePx: 9, bold: false, italic: false, underline: false, align: 'right', color: '#475569' },
          ],
        }),
      });

      // 1) Desktop print hides ref background image via @media print while keeping independent L/R/T/B margins
      const desktopPrintHtml = buildReportPrintHtml(detail, settings, {
        letterhead: true,
        letterheadMode: 'lab',
        customLetterheadDataUrl: 'data:image/png;base64,LH_TWO',
        customHeaderHeightMm: 28,
        customFooterHeightMm: 16,
        customLeftMarginMm: 6,
        customRightMarginMm: 12,
        showSignature: false,
        layout: 'separate',
      });
      expect(desktopPrintHtml).toContain('LH_TWO');
      expect(desktopPrintHtml).toContain('.rx-lh-ref-bg { display: none !important; }');
      expect(desktopPrintHtml).toContain('padding: 28mm 12mm 16mm 6mm;');

      // 2) Patient QR scan KEEPS the exact selected reference letterhead image visibly even in print/PDF download
      const qrHtml = buildQrPortalReportHtml(detail, settings, {
        letterhead: true,
        letterheadMode: 'lab',
        customLetterheadDataUrl: 'data:image/png;base64,LH_TWO',
        customHeaderHeightMm: 28,
        customFooterHeightMm: 16,
        customLeftMarginMm: 6,
        customRightMarginMm: 12,
        showSignature: false,
      });
      expect(qrHtml).toContain('LH_TWO');
      expect(qrHtml).not.toContain('.rx-lh-ref-bg { display: none !important; }');
      expect(qrHtml).not.toContain('class="rx-lab-header"');
      expect(qrHtml).not.toContain('class="rx-sig-block"');

      // 3) Invoice (Designed) renders 2-column parallel footer grid tightly bottom-aligned with custom page margins
      const designedHtml = buildReportPrintHtml(detail, settings, {
        letterhead: true,
        letterheadMode: 'designed',
        showSignature: true,
        layout: 'back_to_back',
      });
      expect(designedHtml).toContain('grid-template-columns:1fr 1fr');
      expect(designedHtml).toContain('justify-content:flex-end');
      expect(designedHtml).toContain('margin: 4mm 7mm 3mm 7mm;');
      expect(designedHtml).toContain('Not valid for medico-legal');
      expect(designedHtml).toContain('24x7 Lab Service');
      expect(designedHtml).toContain('Line 3 Left');
      expect(designedHtml).toContain('Line 4 Right');

      // 4) A4/A5 receipt also uses 2-column parallel footer grid
      const a4Receipt = buildReceiptPrintHtml(detail, settings, 'a4');
      expect(a4Receipt).toContain('grid-template-columns:1fr 1fr');
      expect(a4Receipt).toContain('Not valid for medico-legal');
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
