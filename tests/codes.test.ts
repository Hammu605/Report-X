import { describe, expect, it } from 'vitest';
import { renderCode128Svg, renderQrSvg } from '../src/shared/codes';

describe('inline SVG barcode and QR generators', () => {
  it('renders valid SVG markup for Code-128 and QR payloads', () => {
    const barcode = renderCode128Svg('45064');
    const qr = renderQrSvg('REPORT-X|UID:45064|INV:INV-1001');
    expect(barcode).toContain('<svg');
    expect(barcode).toContain('<rect');
    expect(qr).toContain('<svg');
    expect(qr).toContain('<rect');
  });
});
