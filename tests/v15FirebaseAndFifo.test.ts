import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LabRepository } from '../electron/db/repositories';
import { SqliteStore } from '../electron/db/sqliteStore';
import { buildReportPrintHtml } from '../src/shared/printTemplates';
import { renderQrSvg } from '../src/shared/codes';
import { QR_PORTAL_BASE_URL, RECENT_HISTORY_MAX_ITEMS } from '../src/shared/firebaseConfig';
import type { LabSettings, VisitDetail } from '../src/shared/types';

/** Decodes Version 4-L Byte-mode payload directly out of renderQrSvg output to prove zero truncation. */
function decodeQrV4LPayloadFromSvg(svg: string): string {
  const vbMatch = svg.match(/viewBox="0 0 (\d+) \d+"/);
  const viewDim = Number(vbMatch?.[1] ?? 0);
  const quiet = 4;
  const dim = viewDim - quiet * 2;
  const grid: number[][] = Array.from({ length: dim }, () => Array(dim).fill(0));
  const reserved: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));

  const rectMatches = svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"/g);
  for (const m of rectMatches) {
    const c = Number(m[1]) - quiet;
    const r = Number(m[2]) - quiet;
    if (r >= 0 && r < dim && c >= 0 && c < dim) grid[r][c] = 1;
  }

  const reserveRect = (r0: number, c0: number, r1: number, c1: number) => {
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (r >= 0 && r < dim && c >= 0 && c < dim) reserved[r][c] = true;
      }
    }
  };
  reserveRect(-1, -1, 7, 7);
  reserveRect(-1, dim - 8, 7, dim);
  reserveRect(dim - 8, -1, dim, 7);
  reserveRect(24, 24, 28, 28); // V4 alignment (26,26)
  for (let i = 0; i < dim; i++) {
    reserved[6][i] = true;
    reserved[i][6] = true;
  }
  reserveRect(8, 0, 8, 8);
  reserveRect(0, 8, 8, 8);
  reserveRect(dim - 8, 8, dim - 1, 8);
  reserveRect(8, dim - 8, 8, dim - 1);

  const bits: number[] = [];
  let dir = -1;
  for (let col = dim - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < dim; step++) {
      const r = dir === -1 ? dim - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          const val = grid[r][c];
          bits.push((r + c) % 2 === 0 ? val ^ 1 : val);
        }
      }
    }
    dir = -dir;
  }

  const readInt = (offset: number, len: number) => {
    let v = 0;
    for (let i = 0; i < len; i++) v = (v << 1) | bits[offset + i];
    return v;
  };
  const mode = readInt(0, 4);
  expect(mode).toBe(0b0100);
  const byteLen = readInt(4, 8);
  const out = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) out[i] = readInt(12 + i * 8, 8);
  return new TextDecoder().decode(out);
}

function tmpStorePaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reportx-v15-'));
  return { dbPath: path.join(dir, 'lab.sqlite'), backupDir: path.join(dir, 'backups') };
}

describe('v1.5 Referred By Max-10 FIFO, Scannable QR Token & Multi-PC Cloud Sync', () => {
  it('auto-saves typed Referred By & quick fields with strict FIFO cap of 10 items', async () => {
    const { dbPath, backupDir } = tmpStorePaths();
    const store = await SqliteStore.open(dbPath, backupDir);
    const repo = new LabRepository(store);
    const cbc = repo.listTestGroups()[0];

    for (let i = 1; i <= 12; i += 1) {
      const visit = repo.registerVisit({
        patient: {
          title: 'Mr.',
          fullName: `Patient ${i}`,
          age: 25 + i,
          ageUnit: 'Years',
          gender: 'Male',
          mobile: `98000000${String(i).padStart(2, '0')}`,
        },
        customRefererName: `Dr. Referer ${i}`,
        doctorName: `Consultant ${i}`,
        isHomeCollection: true,
        collectionSlot: `Slot ${i}`,
        collectionAddress: `Address ${i}`,
        items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
        visitDiscount: 0,
        payments: [],
        partnerPriceApplied: false,
      });

      expect(visit.refererName).toBe(`Dr. Referer ${i}`);
      expect(visit.reportToken).toBeTruthy();
      expect(visit.reportToken!.length).toBeGreaterThanOrEqual(20);

      repo.markSamplesCollected([visit.visitTests[0].id], undefined, `Collector ${i}`);
      repo.saveVisitResults(
        visit.id,
        [{ visitTestId: visit.visitTests[0].id, remarks: `Remark ${i}`, results: [] }],
        false,
      );
    }

    const refs = repo.listRecentHistory('referred_by');
    expect(refs.length).toBe(RECENT_HISTORY_MAX_ITEMS);
    expect(refs[0]).toBe('Dr. Referer 12');
    expect(refs).not.toContain('Dr. Referer 1');
    expect(refs).not.toContain('Dr. Referer 2');

    const docs = repo.listRecentHistory('doctor_name');
    expect(docs.length).toBe(10);
    expect(docs[0]).toBe('Consultant 12');

    expect(repo.listRecentHistory('collection_slot').length).toBe(10);
    expect(repo.listRecentHistory('collection_address').length).toBe(10);
    expect(repo.listRecentHistory('collected_by').length).toBe(10);
    expect(repo.listRecentHistory('remarks').length).toBe(10);

    // Selecting SELF must not pollute referred_by history
    const selfVisit = repo.registerVisit({
      patient: { title: 'Ms.', fullName: 'Self Patient', age: 22, ageUnit: 'Years', gender: 'Female', mobile: '9999988888' },
      customRefererName: 'SELF',
      items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });
    expect(selfVisit.refererName).toBe('SELF');
    expect(repo.listRecentHistory('referred_by')).not.toContain('SELF');

    store.close();
  });

  it('embeds public Firebase QR portal URL with visit reportToken into report HTML', async () => {
    const { dbPath, backupDir } = tmpStorePaths();
    const store = await SqliteStore.open(dbPath, backupDir);
    const repo = new LabRepository(store);
    const cbc = repo.listTestGroups()[0];
    const visit = repo.registerVisit({
      patient: { title: 'Mrs.', fullName: 'Anita Sharma', age: 31, ageUnit: 'Years', gender: 'Female', mobile: '9876500001' },
      items: [{ kind: 'group', id: cbc.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [],
      partnerPriceApplied: false,
    });
    const settings: LabSettings = repo.getSettings();
    const html = buildReportPrintHtml(visit as VisitDetail, settings, {
      letterhead: false,
      showSignature: true,
      layout: 'back_to_back',
      includePending: true,
    });

    expect(html).toContain('<svg');
    expect(visit.reportToken).toMatch(/^[A-Za-z0-9_-]{24,}$/);
    expect(QR_PORTAL_BASE_URL).toBe('https://report-x-77e45.web.app');

    // Verify Version 4-L QR encodes all 58 bytes (zero silent truncation!) and respects quiet=4 (41x41 viewBox)
    const fullUrl = `${QR_PORTAL_BASE_URL}/?t=${visit.reportToken}`;
    expect(fullUrl.length).toBeGreaterThanOrEqual(58);
    const qrSvg = renderQrSvg(fullUrl, 82);
    expect(qrSvg).toContain('viewBox="0 0 41 41"');
    expect(decodeQrV4LPayloadFromSvg(qrSvg)).toBe(fullUrl);

    store.close();
  });

  it('exports dirty records + TestGroup parameter edits and merges cleanly onto another PC SQLite DB', async () => {
    const pc1 = tmpStorePaths();
    const pc2 = tmpStorePaths();
    const store1 = await SqliteStore.open(pc1.dbPath, pc1.backupDir);
    const repo1 = new LabRepository(store1);

    // PC 1 customizes Lab Name, adds a new Parameter to a custom TestGroup, and registers a patient
    repo1.updateSettings({ labName: 'Harman Cloud Diagnostics', nextUid: 45200 });
    const customGroup = repo1.upsertTestGroup({
      code: 'CLOUD_VIT',
      name: 'Cloud Vitamin Profile',
      nameOnReport: 'CLOUD VITAMIN PANEL',
      category: 'Biochemistry',
      mrp: 1200,
      partnerPrice: 800,
      sampleType: 'Serum',
      defaultMethod: 'CLIA',
      parameters: [
        {
          code: 'VITD3',
          sectionHeading: 'VITAMINS',
          name: '25-OH Vitamin D',
          unit: 'ng/mL',
          inputType: 'numeric',
          options: [],
          formula: '',
          method: 'CLIA',
          sortOrder: 1,
          ranges: [{ gender: 'Any', ageMinDays: 0, ageMaxDays: 45000, low: 30, high: 100, displayText: '30 - 100' }],
        },
      ],
    });
    const visit = repo1.registerVisit({
      patient: { title: 'Mr.', fullName: 'Gurpreet Gill', age: 35, ageUnit: 'Years', gender: 'Male', mobile: '9815000011' },
      customRefererName: 'Dr. Sandhu Hospital',
      items: [{ kind: 'group', id: customGroup.id, itemDiscount: 0 }],
      visitDiscount: 0,
      payments: [{ amount: 1200, mode: 'UPI' }],
      partnerPriceApplied: false,
    });

    const bundle = repo1.exportDirtySyncBundle();
    expect(bundle.settings?.labName).toBe('Harman Cloud Diagnostics');
    expect(bundle.testGroups.some((g) => g.code === 'CLOUD_VIT' && g.parameters.length === 1)).toBe(true);
    expect(bundle.visits.some((v) => v.id === visit.id && v.reportToken === visit.reportToken)).toBe(true);
    expect(bundle.recentHistory.referred_by?.some((item) => item.value === 'Dr. Sandhu Hospital')).toBe(true);

    repo1.markSyncBundleClean(bundle.cleanTargets);
    const afterClean = repo1.exportDirtySyncBundle();
    expect(afterClean.testGroups.length).toBe(0);
    expect(afterClean.visits.length).toBe(0);

    // PC 2 opens a completely fresh database and pulls PC 1's remote bundle
    const store2 = await SqliteStore.open(pc2.dbPath, pc2.backupDir);
    const repo2 = new LabRepository(store2);
    repo2.applyRemoteSyncBundle(bundle);

    expect(repo2.getSettings().labName).toBe('Harman Cloud Diagnostics');
    expect(repo2.getSettings().nextUid).toBeGreaterThanOrEqual(45201);
    const pulledGroup = repo2.listTestGroups().find((g) => g.code === 'CLOUD_VIT');
    expect(pulledGroup).toBeDefined();
    expect(pulledGroup!.parameters[0].name).toBe('25-OH Vitamin D');
    expect(repo2.getPatientDetail(visit.id).refererName).toBe('Dr. Sandhu Hospital');
    expect(repo2.listRecentHistory('referred_by')).toContain('Dr. Sandhu Hospital');

    // Re-applying identical recentHistory must report appliedCount === 0 (no 45s UI remount churn)
    const noopPull = repo2.applyRemoteSyncBundle({ recentHistory: bundle.recentHistory });
    expect(noopPull.appliedCount).toBe(0);

    // Concurrent offline child merge: PC1 collects payment while PC2 enters lab result on same visit
    const vtId = visit.visitTests[0].id;
    const resId = repo2.getPatientDetail(visit.id).visitTests[0].results[0].id;
    repo1.recordPayment(visit.id, { amount: 250, mode: 'Cash', note: 'PC1 offline fee' });
    repo2.saveVisitResults(
      visit.id,
      [{ visitTestId: vtId, results: [{ resultId: resId, value: '48' }] }],
      true,
    );
    const pc1Delta = repo1.exportDirtySyncBundle();
    const pc2Delta = repo2.exportDirtySyncBundle();
    repo2.applyRemoteSyncBundle({ visits: pc1Delta.visits });
    repo1.applyRemoteSyncBundle({ visits: pc2Delta.visits });

    const syncedVisitPc1 = repo1.getPatientDetail(visit.id);
    const syncedVisitPc2 = repo2.getPatientDetail(visit.id);
    expect(syncedVisitPc1.paidAmount).toBe(1450);
    expect(syncedVisitPc2.paidAmount).toBe(1450);
    expect(syncedVisitPc1.visitTests[0].results[0].value).toBe('48');
    expect(syncedVisitPc2.visitTests[0].results[0].value).toBe('48');

    // Firestore rules must split update/delete cleanly and deny public listing
    const rulesTxt = fs.readFileSync(path.resolve(__dirname, '../firestore.rules'), 'utf8');
    expect(rulesTxt).toContain('allow list: if false;');
    expect(rulesTxt).toContain('allow delete: if request.auth != null');
    expect(rulesTxt).not.toContain('allow update, delete:');

    store1.close();
    store2.close();
  });
});
