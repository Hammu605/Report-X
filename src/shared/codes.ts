// Deterministic inline SVG generators for Code-128B barcodes and QR codes (zero network calls)

const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

export function renderCode128Svg(
  rawValue: string,
  options?: { height?: number; showText?: boolean; barWidth?: number },
): string {
  const text = (rawValue || '00000').replace(/[^\x20-\x7e]/g, '');
  const height = options?.height ?? 36;
  const showText = options?.showText ?? true;
  const unitWidth = options?.barWidth ?? 1.4;

  const startCodeB = 104;
  const codes: number[] = [startCodeB];
  let checksum = startCodeB;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i) - 32;
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  const rects: string[] = [];
  let cursor = 6; // quiet zone
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code] ?? CODE128_PATTERNS[0];
    for (let i = 0; i < pattern.length; i++) {
      const width = Number(pattern[i]) * unitWidth;
      if (i % 2 === 0) {
        rects.push(`<rect x="${cursor.toFixed(2)}" y="2" width="${width.toFixed(2)}" height="${height}" fill="#0f172a"/>`);
      }
      cursor += width;
    }
  }
  const totalWidth = Math.ceil(cursor + 6);
  const totalHeight = showText ? height + 16 : height + 4;
  const label = showText
    ? `<text x="${(totalWidth / 2).toFixed(1)}" y="${height + 13}" text-anchor="middle" font-family="monospace" font-size="10" fill="#0f172a">${escapeXml(text)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}">${rects.join('')}${label}</svg>`;
}

// Compact QR Code Version 2 (25x25) or Version 3 (29x29) deterministic matrix with real finder/timing/alignment patterns + RS ECC
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], eccLen: number): number[] {
  const gen = rsGeneratorPoly(eccLen);
  const res = new Array<number>(data.length + eccLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

export function renderQrSvg(payload: string, size = 82): string {
  // Version 4-L (33x33, 80 data codewords, 20 ECC codewords -> max 78 UTF-8 bytes in Byte mode)
  const rawBytes = new TextEncoder().encode(payload || 'REPORT-X');
  if (rawBytes.length > 78) {
    throw new Error(`QR payload exceeds Version 4-L 78-byte limit (${rawBytes.length} bytes).`);
  }
  const bytes = Array.from(rawBytes);
  const dataCap = 80;
  const eccLen = 20;
  const dim = 33;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, dataCap * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j++) cw = (cw << 1) | bits[i + j];
    codewords.push(cw);
  }
  let padIdx = 0;
  while (codewords.length < dataCap) {
    codewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  const ecc = rsEncode(codewords, eccLen);
  const allCodewords = [...codewords, ...ecc];
  const bitStream: number[] = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i--) bitStream.push((cw >> i) & 1);
  }
  for (let i = 0; i < 7; i++) bitStream.push(0); // remainder bits for V3

  const grid: (number | null)[][] = Array.from({ length: dim }, () => Array(dim).fill(null));
  const reserved: boolean[][] = Array.from({ length: dim }, () => Array(dim).fill(false));

  const setFixed = (r: number, c: number, val: number) => {
    if (r >= 0 && r < dim && c >= 0 && c < dim) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || rr >= dim || cc < 0 || cc >= dim) continue;
        const inBorder = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const isDark =
          inBorder &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFixed(rr, cc, isDark ? 1 : 0);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, dim - 7);
  drawFinder(dim - 7, 0);

  // Alignment pattern for V4 at (26, 26)
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      setFixed(26 + r, 26 + c, dark ? 1 : 0);
    }
  }

  // Timing patterns
  for (let i = 8; i < dim - 8; i++) {
    setFixed(6, i, i % 2 === 0 ? 1 : 0);
    setFixed(i, 6, i % 2 === 0 ? 1 : 0);
  }
  setFixed(dim - 8, 8, 1); // Dark module

  // Reserve format info cells (mask 0, EC level L -> 15-bit format: 111011111000100)
  const formatBits = '111011111000100'.split('').map(Number);
  for (let i = 0; i < 6; i++) {
    setFixed(8, i, formatBits[i]);
    setFixed(dim - 1 - i, 8, formatBits[i]);
  }
  setFixed(8, 7, formatBits[6]);
  setFixed(dim - 7, 8, formatBits[6]);
  setFixed(8, 8, formatBits[7]);
  setFixed(8, dim - 8, formatBits[7]);
  setFixed(7, 8, formatBits[8]);
  setFixed(8, dim - 7, formatBits[8]);
  for (let i = 9; i < 15; i++) {
    setFixed(14 - i, 8, formatBits[i]);
    setFixed(8, dim - 15 + i, formatBits[i]);
  }

  // Zig-zag data placement with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let dir = -1;
  for (let col = dim - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < dim; step++) {
      const r = dir === -1 ? dim - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[r][c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          grid[r][c] = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        }
      }
    }
    dir = -dir;
  }

  const quiet = 4;
  const viewDim = dim + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      if (grid[r][c] === 1) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0f172a"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewDim} ${viewDim}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${viewDim}" height="${viewDim}" fill="#ffffff"/>${rects.join('')}</svg>`;
}
