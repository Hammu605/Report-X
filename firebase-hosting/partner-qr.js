/* Self-contained ISO/IEC 18004 QR Code SVG generator (Versions 1-10, EC Level L, Byte mode, up to 271 UTF-8 bytes).
 * Zero external dependencies — works offline inside Partner Portal & Phone QR Viewer.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.rxRenderQrSvg = factory().renderQrSvg;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = GF_EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, eccLen) {
    var gen = rsGeneratorPoly(eccLen);
    var res = new Array(data.length + eccLen).fill(0);
    for (var i = 0; i < data.length; i++) res[i] = data[i];
    for (var k = 0; k < data.length; k++) {
      var coef = res[k];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          res[k + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // ISO/IEC 18004 Table 9 specs for EC Level L (Versions 1-10)
  var VERSION_SPECS = [
    null,
    { dim: 21, dataCap: 19, eccPerBlock: 7, blocks: [[1, 19]], rem: 0, align: [], maxBytes: 17 },
    { dim: 25, dataCap: 34, eccPerBlock: 10, blocks: [[1, 34]], rem: 7, align: [6, 18], maxBytes: 32 },
    { dim: 29, dataCap: 55, eccPerBlock: 15, blocks: [[1, 55]], rem: 7, align: [6, 22], maxBytes: 53 },
    { dim: 33, dataCap: 80, eccPerBlock: 20, blocks: [[1, 80]], rem: 7, align: [6, 26], maxBytes: 78 },
    { dim: 37, dataCap: 108, eccPerBlock: 26, blocks: [[1, 108]], rem: 7, align: [6, 30], maxBytes: 106 },
    { dim: 41, dataCap: 136, eccPerBlock: 18, blocks: [[2, 68]], rem: 7, align: [6, 34], maxBytes: 134 },
    { dim: 45, dataCap: 156, eccPerBlock: 20, blocks: [[2, 78]], rem: 0, align: [6, 22, 38], maxBytes: 154 },
    { dim: 49, dataCap: 194, eccPerBlock: 24, blocks: [[2, 97]], rem: 0, align: [6, 24, 42], maxBytes: 192 },
    { dim: 53, dataCap: 232, eccPerBlock: 30, blocks: [[2, 116]], rem: 0, align: [6, 26, 46], maxBytes: 230 },
    { dim: 57, dataCap: 274, eccPerBlock: 18, blocks: [[2, 68], [2, 69]], rem: 0, align: [6, 28, 50], maxBytes: 271 }
  ];

  function computeVersionInfoBits(ver) {
    var rem = ver << 12;
    for (var i = 17; i >= 12; i--) {
      if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (ver << 12) | rem;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    var out = [];
    for (var i = 0; i < str.length; i++) {
      out.push(str.charCodeAt(i) & 0xff);
    }
    return out;
  }

  function renderQrSvg(payload, size) {
    var targetSize = size || 82;
    var bytes = encodeUtf8(String(payload || 'REPORT-X'));
    var ver = 0;
    for (var v = 1; v < VERSION_SPECS.length; v++) {
      if (bytes.length <= VERSION_SPECS[v].maxBytes) {
        ver = v;
        break;
      }
    }
    if (ver === 0) {
      throw new Error('QR payload exceeds Version 10-L 271-byte limit (' + bytes.length + ' bytes).');
    }
    var spec = VERSION_SPECS[ver];
    var dim = spec.dim;
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    pushBits(4, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (var bi = 0; bi < bytes.length; bi++) pushBits(bytes[bi], 8);
    pushBits(0, Math.min(4, spec.dataCap * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = [];
    for (var ci = 0; ci < bits.length; ci += 8) {
      var cw = 0;
      for (var cj = 0; cj < 8; cj++) cw = (cw << 1) | bits[ci + cj];
      codewords.push(cw);
    }
    var padIdx = 0;
    while (codewords.length < spec.dataCap) {
      codewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
      padIdx++;
    }

    // Split data codewords into RS blocks and interleave data + ECC
    var dataBlocks = [];
    var eccBlocks = [];
    var offset = 0;
    var maxDataLen = 0;
    for (var g = 0; g < spec.blocks.length; g++) {
      var count = spec.blocks[g][0];
      var len = spec.blocks[g][1];
      if (len > maxDataLen) maxDataLen = len;
      for (var b = 0; b < count; b++) {
        var blk = codewords.slice(offset, offset + len);
        offset += len;
        dataBlocks.push(blk);
        eccBlocks.push(rsEncode(blk, spec.eccPerBlock));
      }
    }

    var interleaved = [];
    for (var idx = 0; idx < maxDataLen; idx++) {
      for (var db = 0; db < dataBlocks.length; db++) {
        if (idx < dataBlocks[db].length) interleaved.push(dataBlocks[db][idx]);
      }
    }
    for (var eIdx = 0; eIdx < spec.eccPerBlock; eIdx++) {
      for (var eb = 0; eb < eccBlocks.length; eb++) {
        interleaved.push(eccBlocks[eb][eIdx]);
      }
    }

    var bitStream = [];
    for (var iw = 0; iw < interleaved.length; iw++) {
      for (var sh = 7; sh >= 0; sh--) bitStream.push((interleaved[iw] >> sh) & 1);
    }
    for (var rm = 0; rm < spec.rem; rm++) bitStream.push(0);

    var grid = [];
    var reserved = [];
    for (var r0 = 0; r0 < dim; r0++) {
      grid.push(new Array(dim).fill(null));
      reserved.push(new Array(dim).fill(false));
    }

    function setFixed(r, c, val) {
      if (r >= 0 && r < dim && c >= 0 && c < dim) {
        grid[r][c] = val;
        reserved[r][c] = true;
      }
    }

    function drawFinder(fr, fc) {
      for (var r = -1; r <= 7; r++) {
        for (var c = -1; c <= 7; c++) {
          var rr = fr + r;
          var cc = fc + c;
          if (rr < 0 || rr >= dim || cc < 0 || cc >= dim) continue;
          var inBorder = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          var isDark =
            inBorder && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setFixed(rr, cc, isDark ? 1 : 0);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, dim - 7);
    drawFinder(dim - 7, 0);

    // Alignment patterns (skip corners overlapping finder patterns)
    var centers = spec.align;
    for (var ai = 0; ai < centers.length; ai++) {
      for (var aj = 0; aj < centers.length; aj++) {
        var ar = centers[ai];
        var ac = centers[aj];
        if ((ar === 6 && ac === 6) || (ar === 6 && ac === dim - 7) || (ar === dim - 7 && ac === 6)) continue;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setFixed(ar + dr, ac + dc, dark ? 1 : 0);
          }
        }
      }
    }

    // Timing patterns
    for (var t = 8; t < dim - 8; t++) {
      setFixed(6, t, t % 2 === 0 ? 1 : 0);
      setFixed(t, 6, t % 2 === 0 ? 1 : 0);
    }
    setFixed(dim - 8, 8, 1);

    // Format info (EC L, mask 0 -> 111011111000100)
    var fmt = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
    for (var fi = 0; fi < 6; fi++) {
      setFixed(8, fi, fmt[fi]);
      setFixed(dim - 1 - fi, 8, fmt[fi]);
    }
    setFixed(8, 7, fmt[6]);
    setFixed(dim - 7, 8, fmt[6]);
    setFixed(8, 8, fmt[7]);
    setFixed(8, dim - 8, fmt[7]);
    setFixed(7, 8, fmt[8]);
    setFixed(8, dim - 7, fmt[8]);
    for (var fj = 9; fj < 15; fj++) {
      setFixed(14 - fj, 8, fmt[fj]);
      setFixed(8, dim - 15 + fj, fmt[fj]);
    }

    // Version info blocks for V7-V10
    if (ver >= 7) {
      var vBits = computeVersionInfoBits(ver);
      for (var k = 0; k < 18; k++) {
        var bit = (vBits >> k) & 1;
        var row = Math.floor(k / 3);
        var col = dim - 11 + (k % 3);
        setFixed(row, col, bit);
        setFixed(col, row, bit);
      }
    }

    // Zig-zag data placement with mask 0: (r + c) % 2 === 0
    var bitPos = 0;
    var dir = -1;
    for (var colIdx = dim - 1; colIdx > 0; colIdx -= 2) {
      if (colIdx === 6) colIdx--;
      for (var step = 0; step < dim; step++) {
        var rowIdx = dir === -1 ? dim - 1 - step : step;
        for (var colOff = 0; colOff < 2; colOff++) {
          var ccIdx = colIdx - colOff;
          if (!reserved[rowIdx][ccIdx]) {
            var dataBit = bitPos < bitStream.length ? bitStream[bitPos++] : 0;
            grid[rowIdx][ccIdx] = (rowIdx + ccIdx) % 2 === 0 ? dataBit ^ 1 : dataBit;
          }
        }
      }
      dir = -dir;
    }

    var quiet = 4;
    var viewDim = dim + quiet * 2;
    var rects = [];
    for (var gr = 0; gr < dim; gr++) {
      for (var gc = 0; gc < dim; gc++) {
        if (grid[gr][gc] === 1) {
          rects.push('<rect x="' + (gc + quiet) + '" y="' + (gr + quiet) + '" width="1" height="1" fill="#0f172a"/>');
        }
      }
    }
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
      viewDim +
      ' ' +
      viewDim +
      '" width="' +
      targetSize +
      '" height="' +
      targetSize +
      '" shape-rendering="crispEdges"><rect width="' +
      viewDim +
      '" height="' +
      viewDim +
      '" fill="#ffffff"/>' +
      rects.join('') +
      '</svg>'
    );
  }

  return { renderQrSvg: renderQrSvg, VERSION_SPECS: VERSION_SPECS, computeVersionInfoBits: computeVersionInfoBits };
});
