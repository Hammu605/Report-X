import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { validateBufferedNumberText } from '../src/components/BufferedNumberInput';
import {
  extractFormulaIdentifiers,
  parseRangeTextBounds,
  slugifyParamCode,
} from '../src/components/testGroups/ParameterEditorModal';
import { applyDerivedAndFlags, computeFillProgress } from '../src/lib/clinicalHelpers';
import { buildDirectVisitPartnerBookingPayload, derivePartnerCode } from '../src/lib/partnerPortalService';
import { evaluateDerivedParameters, evaluateFormulaPreview } from '../src/shared/calculations';
import { buildReportPrintHtml } from '../src/shared/printTemplates';
import { sanitizeRichHtml } from '../src/shared/templates/helpers';
import type { LabSettings } from '../src/shared/types';

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 'default',
    labName: 'Harman Diagnostic Lab',
    tagline: '',
    address: 'Main Road',
    phones: '9876543210',
    email: 'lab@test.in',
    website: '',
    nablNumber: '',
    footerText: 'End of Report',
    logoDataUrl: '',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.08,
    doctorName: 'Dr. Test',
    doctorQualification: 'MD',
    signatureDataUrl: '',
    dualSignatureEnabled: false,
    techName: 'D.M.L.T.',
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
    updatedAt: '2026-12-29T10:00:00.000Z',
    ...overrides,
  };
}

describe('v1.9.0 Reportify Pro Test Studio, Rich Text, Clearable Inputs, Direct Partner Sync & Portal Viewer', () => {
  it('sanitizes rich HTML with a strict allowlist (blocks script/on*/javascript: while keeping bold/list/table)', () => {
    const dirty =
      '<p>Hello <strong>World</strong></p>' +
      '<script>alert(1)</script>' +
      '<iframe src="https://evil.test"></iframe>' +
      '<table onclick="steal()" style="border-collapse:collapse;background:url(javascript:alert(1))">' +
      '<tr><th style="border:1px solid #999;font-weight:700">H1</th></tr>' +
      '<tr><td>Val</td></tr></table>' +
      '<ul><li>Item 1</li></ul>';
    const clean = sanitizeRichHtml(dirty);
    expect(clean).toContain('<strong>World</strong>');
    expect(clean).toContain('<table');
    expect(clean).toContain('<th style="border:1px solid #999;font-weight:700">H1</th>');
    expect(clean).toContain('<ul><li>Item 1</li></ul>');
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/<iframe/i);
    expect(clean).not.toMatch(/onclick/i);
    expect(clean).not.toMatch(/javascript:/i);
  });

  it('persists & syncs isSectionLabel, interpretationHtml, and formulaDecimals (1/2/3/null) through SQLite & report HTML', async () => {
    const dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v190-a-'));
    const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v190-b-'));
    const storeA = await SqliteStore.open(path.join(dirA, 'lab.sqlite'), path.join(dirA, 'bak'));
    const storeB = await SqliteStore.open(path.join(dirB, 'lab.sqlite'), path.join(dirB, 'bak'));
    try {
      const repoA = new LabRepository(storeA);
      const repoB = new LabRepository(storeB);

      const created = repoA.upsertTestGroup({
        code: 'V19STUDIO',
        name: 'V19 Custom Panel',
        nameOnReport: 'Custom Panel Report',
        reportType: 'PARAMETERS',
        category: 'Biochemistry Report',
        mrp: 500,
        partnerPrice: 350,
        sampleType: 'Serum (SST), EDTA Whole Blood',
        defaultMethod: 'CLIA',
        defaultRemarks: '<p><strong>Summary:</strong> Correlate clinically.</p><table><tr><td>Grade</td><td>Mild</td></tr></table>',
        active: true,
        parameters: [
          {
            code: 'SEC_RBC',
            sectionHeading: '',
            name: 'Red Cell Section',
            unit: '',
            inputType: 'text',
            options: [],
            formula: '',
            formulaDecimals: null,
            isSectionLabel: true,
            interpretationHtml: '',
            method: '',
            sortOrder: 1,
            ranges: [],
          },
          {
            code: 'HB',
            sectionHeading: '',
            name: 'Haemoglobin',
            unit: 'g/dL',
            inputType: 'numeric',
            options: [],
            formula: '',
            formulaDecimals: null,
            isSectionLabel: false,
            interpretationHtml: '<p><em>Low indicates anemia.</em></p>',
            method: 'Cyanmethemoglobin',
            sortOrder: 2,
            ranges: [{ gender: 'Male', ageMinDays: 0, ageMaxDays: 36500, low: 13, high: 17, displayText: '13 - 17' }],
          },
          {
            code: 'RBC',
            sectionHeading: '',
            name: 'RBC Count',
            unit: 'M/uL',
            inputType: 'numeric',
            options: [],
            formula: '',
            formulaDecimals: null,
            isSectionLabel: false,
            interpretationHtml: '',
            method: '',
            sortOrder: 3,
            ranges: [{ gender: 'Any', ageMinDays: 0, ageMaxDays: 36500, low: 4.5, high: 5.9, displayText: '4.5 - 5.9' }],
          },
          {
            code: 'RATIO',
            sectionHeading: '',
            name: 'Hb/RBC Ratio',
            unit: 'pg',
            inputType: 'numeric',
            options: [],
            formula: 'HB / RBC',
            formulaDecimals: 3,
            isSectionLabel: false,
            interpretationHtml: '',
            method: '',
            sortOrder: 4,
            ranges: [],
          },
        ],
      });

      expect(created.parameters[0].isSectionLabel).toBe(true);
      expect(created.parameters[1].interpretationHtml).toContain('anemia');
      expect(created.parameters[3].formulaDecimals).toBe(3);

      // Verify formulaDecimals formatting in evaluateDerivedParameters & preview
      const derived = evaluateDerivedParameters(created.parameters, { HB: '14', RBC: '5' });
      expect(derived.RATIO).toBe('2.800');
      expect(evaluateFormulaPreview('(HB / RBC)', { HB: 14, RBC: 5 }, 1)).toBe('2.8');
      expect(evaluateFormulaPreview('(HB / RBC)', { HB: 14, RBC: 5 }, 2)).toBe('2.80');
      expect(evaluateFormulaPreview('(HB / RBC)', { HB: 14, RBC: 5 }, 3)).toBe('2.800');
      expect(evaluateFormulaPreview('(HB / RBC)', { HB: 10, RBC: 5 }, null)).toBe('2');

      // Sync group from A -> B and confirm all 3 fields survive
      const bundle = repoA.exportDirtySyncBundle();
      repoB.applyRemoteSyncBundle(bundle);
      const syncedGroup = repoB.listTestGroups().find((g) => g.code === 'V19STUDIO')!;
      expect(syncedGroup.parameters[0].isSectionLabel).toBe(true);
      expect(syncedGroup.parameters[1].interpretationHtml).toContain('Low indicates anemia');
      expect(syncedGroup.parameters[3].formulaDecimals).toBe(3);

      // Register visit on A, fill values, confirm progress excludes section label & auto-formula runs with 3 decimals
      const visit = repoA.registerVisit({
        patient: { title: 'Mr.', fullName: 'Sandeep Singh', age: 30, ageUnit: 'Years', gender: 'Male', mobile: '9876500001' },
        items: [{ kind: 'group', id: created.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: false,
      });
      const vtWithValues = {
        ...visit.visitTests[0],
        results: visit.visitTests[0].results.map((r) =>
          r.parameterCode === 'HB' ? { ...r, value: '14' } : r.parameterCode === 'RBC' ? { ...r, value: '5' } : r,
        ),
      };
      const evaluated = applyDerivedAndFlags(vtWithValues);
      expect(evaluated.results.find((r) => r.parameterCode === 'RATIO')?.value).toBe('2.800');
      expect(computeFillProgress([evaluated])).toEqual({ filled: 3, total: 3, percent: 100 });

      const detailWithEval = { ...visit, visitTests: [evaluated] };
      const html = buildReportPrintHtml(detailWithEval, makeSettings(), {
        letterhead: true,
        letterheadMode: 'designed',
        showSignature: true,
        layout: 'separate',
      });
      expect(html).toContain('rx-section-label-row');
      expect(html).toContain('Red Cell Section');
      expect(html).toContain('Low indicates anemia.');
      expect(html).toContain('2.800');
      expect(html).toContain('Correlate clinically.');
      expect(html).toContain('<table');
    } finally {
      storeA.close();
      storeB.close();
      fs.rmSync(dirA, { recursive: true, force: true });
      fs.rmSync(dirB, { recursive: true, force: true });
    }
  });

  it('validates BufferedNumberInput clearing/required rules and ParameterEditorModal helpers', () => {
    expect(validateBufferedNumberText('', { required: true })).toEqual({
      valid: false,
      parsed: null,
      error: 'Required',
    });
    expect(validateBufferedNumberText('', { required: false })).toEqual({
      valid: true,
      parsed: null,
      error: null,
    });
    expect(validateBufferedNumberText('5', { required: true, min: 10 })).toEqual({
      valid: false,
      parsed: 5,
      error: 'Min 10',
    });
    expect(validateBufferedNumberText('42.5', { required: true, min: 0, max: 100 })).toEqual({
      valid: true,
      parsed: 42.5,
      error: null,
    });

    expect(slugifyParamCode('Total Bilirubin (Serum)', 1)).toBe('TOTAL_BILIRUBIN_SE');
    expect(parseRangeTextBounds('70-110')).toEqual({ low: '70', high: '110' });
    expect(parseRangeTextBounds('< 200')).toEqual({ low: '', high: '200' });
    expect(parseRangeTextBounds('>= 5.5')).toEqual({ low: '5.5', high: '' });
    expect(parseRangeTextBounds('Negative')).toEqual({});
    expect(extractFormulaIdentifiers('(TBIL - DBIL) / 2')).toEqual(['TBIL', 'DBIL']);
  });

  it('builds direct lab visit Partner Portal payloads (skips SELF) and verifies firestore.rules + UI contracts', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v190-sync-'));
    const store = await SqliteStore.open(path.join(dir, 'lab.sqlite'), path.join(dir, 'bak'));
    try {
      const repo = new LabRepository(store);
      const grp = repo.listTestGroups()[0];
      const ref = repo.upsertReferer({
        name: 'City Clinic',
        refererType: 'Clinic',
        phone: '9988001122',
        email: 'city@clinic.in',
        clinic: 'City',
        commissionPercent: 10,
        notes: '',
        partnerPriceEnabled: true,
        partnerDiscountPercent: 20,
        partnerLoginEnabled: true,
        letterheadEnabled: true,
      });

      const selfVisit = repo.registerVisit({
        patient: { title: 'Mr.', fullName: 'Walk In', age: 22, ageUnit: 'Years', gender: 'Male', mobile: '9000000001' },
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: false,
      });
      expect(buildDirectVisitPartnerBookingPayload(selfVisit, 'uid123', { labName: 'Lab A' })).toBeNull();

      const partnerVisit = repo.registerVisit({
        patient: { title: 'Mrs.', fullName: 'Phone Call Case', age: 35, ageUnit: 'Years', gender: 'Female', mobile: '9000000002' },
        refererId: ref.id,
        items: [{ kind: 'group', id: grp.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: true,
      });
      const payload = buildDirectVisitPartnerBookingPayload(partnerVisit, 'uid123', { labName: 'Lab A' });
      expect(payload).not.toBeNull();
      expect(payload?.id).toBe(`visit_${partnerVisit.id}`);
      expect(payload?.partnerCode).toBe(derivePartnerCode('uid123', ref.id));
      expect(payload?.source).toBe('lab_direct');
      expect(payload?.status).toBe('confirmed');
      expect(payload?.reportToken).toBe(partnerVisit.reportToken);

      const completedPayload = buildDirectVisitPartnerBookingPayload(
        { ...partnerVisit, status: 'completed' },
        'uid123',
        { labName: 'Lab A' },
      );
      expect(completedPayload?.status).toBe('completed');

      const root = path.resolve(__dirname, '..');
      const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
      expect(rules).toContain('isSignedIn() && (isAdmin() || request.resource.data.labUid == request.auth.uid)');

      const patientDetailSrc = fs.readFileSync(path.join(root, 'src/pages/PatientDetailPage.tsx'), 'utf8');
      expect(patientDetailSrc).toContain('aria-label="Search tests to add"');

      const editorSrc = fs.readFileSync(path.join(root, 'src/components/TestGroupEditorModal.tsx'), 'utf8');
      expect(editorSrc).toContain('w-screen h-screen');
      expect(editorSrc).toContain('End-of-report summary');
      expect(editorSrc).toContain('Add First Parameter');

      const paramEditorSrc = fs.readFileSync(path.join(root, 'src/components/testGroups/ParameterEditorModal.tsx'), 'utf8');
      expect(paramEditorSrc).toContain('Use as a section label (no value)');
      expect(paramEditorSrc).toContain('Calculated value (formula)');
      expect(paramEditorSrc).toContain('Test Formula');

      const partnerHtml = fs.readFileSync(path.join(root, 'firebase-hosting/partner.html'), 'utf8');
      expect(partnerHtml).toContain('id="partnerLhSelect"');
      expect(partnerHtml).toContain('Lab Direct');
      expect(partnerHtml).toContain('var desktopW = 794;');

      const indexHtml = fs.readFileSync(path.join(root, 'firebase-hosting/index.html'), 'utf8');
      expect(indexHtml).toContain("urlP.get('lh')");
      expect(indexHtml).toContain("partnerAccounts/");
    } finally {
      store.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
