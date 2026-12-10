import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveBatchPdfTargets, sanitizePdfFilename } from '../electron/pdfHelpers';

describe('v1.1 IPC bridge, sanitized PDF paths, and batch PDF targets', () => {
  it('sanitizes unsafe filenames and deduplicates batch PDF targets', () => {
    expect(sanitizePdfFilename('../../../etc/passwd')).toBe('etc_passwd.pdf');
    expect(sanitizePdfFilename('Patient: "Aarav/1"*?.pdf')).toBe('Patient_Aarav_1.pdf');
    expect(sanitizePdfFilename('   ')).toBe('report.pdf');

    const targets = resolveBatchPdfTargets('/tmp/out', [
      { html: '<h1>1</h1>', filename: 'Report: 45001.pdf' },
      { html: '<h1>2</h1>', filename: 'Report: 45001.pdf' },
      { html: '<h1>3</h1>', filename: '../INV/102' },
    ]);

    expect(targets.map((t) => path.basename(t.filePath))).toEqual([
      'Report_45001.pdf',
      'Report_45001_2.pdf',
      'INV_102.pdf',
    ]);
  });

  it('exposes all v1.1 methods in preload.ts, main.ts, and src/lib/api.ts', () => {
    const root = path.resolve(__dirname, '..');
    const preload = fs.readFileSync(path.join(root, 'electron/preload.ts'), 'utf8');
    const main = fs.readFileSync(path.join(root, 'electron/main.ts'), 'utf8');
    const api = fs.readFileSync(path.join(root, 'src/lib/api.ts'), 'utf8');

    const requiredMethods = [
      'approveVisitTests',
      'unapproveVisitTest',
      'updateVisitDetails',
      'deleteVisit',
      'listAuditLogs',
      'listTestCategories',
      'upsertTestCategory',
      'listQcControls',
      'upsertQcControl',
      'recordQcEntry',
      'listQcEntries',
      'batchExportPdfs',
    ];

    for (const m of requiredMethods) {
      expect(preload).toContain(m);
      expect(main).toContain(`lab:${m}`);
      expect(api).toContain(m);
    }

    expect(main).toContain('showErrorBox');
    expect(main).toContain("process.platform !== 'darwin'");
  });
});
