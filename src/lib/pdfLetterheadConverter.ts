import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PartnerLetterheadFile } from '../shared/types';

let workerConfigured = false;

function ensurePdfWorker(): void {
  if (workerConfigured) return;
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  workerConfigured = true;
}

function base64ToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * Converts a picked PDF letterhead file (data:application/pdf;base64,...) into
 * A4-proportioned JPEG/PNG image templates using offline bundled pdfjs-dist so
 * they can preview, print, and sync inside partner letterheads seamlessly.
 */
export async function convertPdfLetterheadToImages(
  pdfFile: PartnerLetterheadFile,
  maxPages = 6,
): Promise<PartnerLetterheadFile[]> {
  if (!pdfFile.dataUrl || !pdfFile.dataUrl.startsWith('data:application/pdf')) {
    return [];
  }
  ensurePdfWorker();
  const bytes = base64ToUint8Array(pdfFile.dataUrl);
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  const out: PartnerLetterheadFile[] = [];

  try {
    const pageCount = Math.min(pdf.numPages, maxPages);
    const cleanBaseName = pdfFile.name.replace(/\.pdf$/i, '').trim() || 'Letterhead';

    for (let pageNo = 1; pageNo <= pageCount; pageNo += 1) {
      const page = await pdf.getPage(pageNo);
      const baseViewport = page.getViewport({ scale: 1 });
      const targetWidthPx = 1240;
      const scale = Math.min(2.5, Math.max(1.0, targetWidthPx / Math.max(1, baseViewport.width)));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({
        canvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      out.push({
        id: `${pdfFile.id}-p${pageNo}`,
        name: pageCount > 1 ? `${cleanBaseName} (Page ${pageNo}).jpg` : `${cleanBaseName}.jpg`,
        mimeType: 'image/jpeg',
        dataUrl,
        sizeBytes: Math.round((dataUrl.length * 3) / 4),
        addedAt: pdfFile.addedAt,
      });
    }
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
  return out;
}

/**
 * Expands picked files array by converting any PDF documents into print-ready images
 * while preserving PNG/JPG/WebP/SVG images as-is.
 */
export async function expandLetterheadFilesWithPdfPages(
  files: PartnerLetterheadFile[],
): Promise<PartnerLetterheadFile[]> {
  const expanded: PartnerLetterheadFile[] = [];
  for (const file of files) {
    if (file.mimeType === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      const converted = await convertPdfLetterheadToImages(file);
      if (converted.length > 0) {
        expanded.push(...converted);
      } else {
        expanded.push(file);
      }
    } else {
      expanded.push(file);
    }
  }
  return expanded;
}
