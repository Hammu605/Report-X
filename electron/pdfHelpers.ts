import path from 'node:path';
import { sanitizeFilename } from '../src/shared/calculations';

export function sanitizePdfFilename(raw: string): string {
  const withoutExt = (raw ?? '')
    .replace(/(\.\.(?:[/\\]|$))+/g, '')
    .replace(/\.pdf$/i, '');
  const stem = sanitizeFilename(withoutExt);
  return `${stem}.pdf`;
}

export function resolveBatchPdfTargets(
  dirPath: string,
  items: Array<{ html: string; filename: string }>,
): Array<{ html: string; filePath: string }> {
  const used = new Map<string, number>();
  return items.map((item) => {
    const safeName = sanitizePdfFilename(item.filename);
    const stem = safeName.replace(/\.pdf$/i, '');
    const count = used.get(safeName) ?? 0;
    used.set(safeName, count + 1);
    const uniqueName = count === 0 ? safeName : `${stem}_${count + 1}.pdf`;
    return {
      html: item.html,
      filePath: path.join(dirPath, uniqueName),
    };
  });
}
