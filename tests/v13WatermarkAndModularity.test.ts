import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { buildReportPrintHtml } from '../src/shared/printTemplates';
import type { LabSettings, VisitDetail } from '../src/shared/types';

function makeVisit(approved = true): VisitDetail {
  return {
    id: 'v1',
    patientId: 'p1',
    invoiceNo: 'INV-1300',
    patientSnapshot: {
      uid: '45300',
      title: 'Mr.',
      fullName: 'Arjun Mehta',
      age: 35,
      ageUnit: 'Years',
      gender: 'Male',
      mobile: '9876543210',
      email: '',
      address: '',
      careOf: '',
    },
    refererName: 'SELF',
    doctorName: 'Dr. Verma',
    partnerPriceApplied: false,
    isHomeCollection: false,
    collectionSlot: '',
    collectionAddress: '',
    subtotal: 400,
    discount: 0,
    total: 400,
    paidAmount: 400,
    balance: 0,
    visitDate: '2026-12-11T09:00:00Z',
    printMode: 'back_to_back',
    status: 'completed',
    billingItems: [
      { id: 'b1', visitId: 'v1', itemType: 'group', refId: 'g1', code: 'CBCCWE101', name: 'CBC', unitPrice: 400, itemDiscount: 0, netAmount: 400 },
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
        mrp: 400,
        status: 'completed',
        approved,
        approvedAt: approved ? '2026-12-11T10:00:00Z' : null,
        approvedBy: approved ? 'Dr. Verma' : '',
        sampleCollected: true,
        sampleCollectedAt: '2026-12-11T09:10:00Z',
        collectedBy: 'Ravi',
        completedAt: '2026-12-11T10:00:00Z',
        remarks: '',
        results: [
          {
            id: 'r1',
            visitTestId: 'vt1',
            parameterId: 'p1',
            parameterCode: 'HB',
            parameterName: 'Haemoglobin',
            sectionHeading: '',
            value: '14.5',
            unit: 'g/dL',
            flag: 'normal',
            refDisplay: '13.0 - 17.0',
            inputType: 'numeric',
            options: [],
            formula: '',
            note: '',
            sortOrder: 1,
          },
        ],
      },
    ],
    previousVisits: [],
    createdAt: '2026-12-11T09:00:00Z',
    updatedAt: '2026-12-11T10:00:00Z',
  };
}

function makeSettings(overrides: Partial<LabSettings> = {}): LabSettings {
  return {
    id: 's1',
    labName: 'Apex Diagnostics',
    tagline: '',
    address: '',
    phones: '9999999999',
    email: '',
    website: '',
    nablNumber: '',
    footerText: '',
    logoDataUrl: 'data:image/png;base64,HEADER_LOGO',
    bannerDataUrl: '',
    watermarkDataUrl: '',
    watermarkEnabled: false,
    watermarkOpacity: 0.14,
    watermarkMode: 'off',
    watermarkText: '',
    watermarkFontFamily: 'Arial, Helvetica, sans-serif',
    watermarkFontSizePx: 48,
    watermarkFontWeight: 'bold',
    watermarkColor: '#64748b',
    watermarkAngleDeg: -32,
    doctorName: 'Dr. Verma',
    doctorQualification: 'MD Path',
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
    showDraftWatermark: true,
    receiptFormatDefault: 'a5',
    barcodeWidthMm: 50,
    barcodeHeightMm: 25,
    uidPrefix: '',
    nextUid: 45001,
    invoicePrefix: 'INV-',
    nextInvoiceNo: 1001,
    updatedAt: '2026-12-11T00:00:00Z',
    ...overrides,
  };
}

describe('v1.3 Watermark Studio, ON/OFF toggle, DB migration, and modular split', () => {
  it('migrates v1.2 DB cleanly, defaults fresh watermarkMode to off, and persists text/font/color/angle/opacity settings', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v13-'));
    const dbPath = path.join(dir, 'v13.sqlite');
    const bakDir = path.join(dir, 'bak');

    const store1 = await SqliteStore.open(dbPath, bakDir);
    const repo1 = new LabRepository(store1);
    const initial = repo1.getSettings();
    expect(initial.watermarkMode).toBe('off');
    expect(initial.watermarkFontSizePx).toBe(48);
    expect(initial.watermarkAngleDeg).toBe(-32);
    expect(initial.watermarkColor).toBe('#64748b');

    repo1.updateSettings({
      watermarkMode: 'text',
      watermarkEnabled: true,
      watermarkText: 'CONFIDENTIAL LAB',
      watermarkFontFamily: 'Georgia',
      watermarkFontSizePx: 62,
      watermarkFontWeight: 'normal',
      watermarkColor: '#0284c7',
      watermarkAngleDeg: -45,
      watermarkOpacity: 0.16,
    });
    store1.close();

    const store2 = await SqliteStore.open(dbPath, bakDir);
    const repo2 = new LabRepository(store2);
    const reloaded = repo2.getSettings();
    expect(reloaded.watermarkMode).toBe('text');
    expect(reloaded.watermarkText).toBe('CONFIDENTIAL LAB');
    expect(reloaded.watermarkFontFamily).toBe('Georgia');
    expect(reloaded.watermarkFontSizePx).toBe(62);
    expect(reloaded.watermarkFontWeight).toBe('normal');
    expect(reloaded.watermarkColor).toBe('#0284c7');
    expect(reloaded.watermarkAngleDeg).toBe(-45);
    expect(reloaded.watermarkOpacity).toBe(0.16);
    store2.close();

    // Verify upgrading v1.2 DB that had logoDataUrl but no custom watermark_data_url disables surprise logo watermark
    const legacyPath = path.join(dir, 'v12-logo-only.sqlite');
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const legacy = new SQL.Database();
    legacy.run(`
      CREATE TABLE settings (
        id TEXT PRIMARY KEY,
        lab_name TEXT NOT NULL,
        logo_data_url TEXT NOT NULL DEFAULT '',
        watermark_data_url TEXT NOT NULL DEFAULT '',
        watermark_enabled INTEGER NOT NULL DEFAULT 1,
        watermark_opacity REAL NOT NULL DEFAULT 0.07,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO settings VALUES ('default-lab-settings', 'Logo Lab', 'data:image/png;base64,LOGO', '', 1, 0.08, '2026-12-10', '2026-12-10');
    `);
    fs.writeFileSync(legacyPath, Buffer.from(legacy.export()));
    legacy.close();

    const store3 = await SqliteStore.open(legacyPath, bakDir);
    const repo3 = new LabRepository(store3);
    expect(repo3.getSettings().watermarkMode).toBe('off');
    store3.close();
  });

  it('renders custom styled text/image watermarks, blocks accidental logo watermark when off, and honors showWatermark print toggle', () => {
    // 1) When watermarkMode === 'off', uploaded logoDataUrl must NOT stamp a report watermark
    const cleanHtml = buildReportPrintHtml(makeVisit(true), makeSettings({ watermarkMode: 'off', watermarkEnabled: true }), {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
    });
    expect(cleanHtml).not.toContain('position:fixed;top:52%');

    // 2) Text watermark renders escaped custom text, font, size, color, angle, and opacity
    const textSettings = makeSettings({
      watermarkMode: 'text',
      watermarkEnabled: true,
      watermarkText: 'APEX <LAB> COPY',
      watermarkFontFamily: 'Georgia',
      watermarkFontSizePx: 60,
      watermarkFontWeight: 'normal',
      watermarkColor: '#0284c7',
      watermarkAngleDeg: -45,
      watermarkOpacity: 0.18,
    });
    const textHtml = buildReportPrintHtml(makeVisit(false), textSettings, {
      letterhead: false,
      showSignature: true,
      layout: 'back_to_back',
      showWatermark: true,
    });
    expect(textHtml).toContain('APEX &lt;LAB&gt; COPY');
    expect(textHtml).toContain('60px');
    expect(textHtml).toContain('#0284c7');
    expect(textHtml).toContain('rotate(-45deg)');
    expect(textHtml).toContain('opacity:0.18');
    expect(textHtml).toContain('DRAFT / UNAPPROVED');

    // 3) Print-time showWatermark: false suppresses BOTH custom watermark & DRAFT watermark
    const noWmHtml = buildReportPrintHtml(makeVisit(false), textSettings, {
      letterhead: true,
      showSignature: true,
      layout: 'back_to_back',
      showWatermark: false,
    });
    expect(noWmHtml).not.toContain('APEX &lt;LAB&gt; COPY');
    expect(noWmHtml).not.toContain('DRAFT / UNAPPROVED');

    // 4) Invalid color / script payload in font or color is safely neutralized
    const tampered = buildReportPrintHtml(
      makeVisit(true),
      makeSettings({
        watermarkMode: 'text',
        watermarkEnabled: true,
        watermarkText: 'TEST',
        watermarkColor: 'red;position:absolute' as any,
        watermarkFontFamily: 'Arial;color:red' as any,
      }),
      { letterhead: true, showSignature: true, layout: 'back_to_back' },
    );
    expect(tampered).not.toContain('color:red');
  });

  it('ships modular architecture across seeds, print templates, PageSetup components, repositories, and PrintPreviewModal Watermark toggle', () => {
    const root = path.resolve(__dirname, '..');
    expect(fs.existsSync(path.join(root, 'src/shared/seeds/packages.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/shared/templates/reportTemplate.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'src/components/pageSetup/WatermarkTab.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'electron/db/repos/settingsRepo.ts'))).toBe(true);

    const previewModalSrc = fs.readFileSync(path.join(root, 'src/components/PrintPreviewModal.tsx'), 'utf8');
    expect(previewModalSrc).toContain('isMasterWatermarkEnabled');
    expect(previewModalSrc).toContain('showWatermark');

    const wfSrc = fs.readFileSync(path.join(root, '.github/workflows/build-windows-exe.yml'), 'utf8');
    expect(wfSrc).toContain('v${{ steps.pkg.outputs.version }}');
  });
});
