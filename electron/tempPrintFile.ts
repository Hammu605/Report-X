import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export function writeTempHtmlFile(html: string, baseDir: string = os.tmpdir()): string {
  fs.mkdirSync(baseDir, { recursive: true });
  const filePath = path.join(baseDir, `report-x-print-${randomUUID()}.html`);
  fs.writeFileSync(filePath, html, 'utf8');
  return filePath;
}
