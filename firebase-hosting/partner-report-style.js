/* Shared Partner Portal & Phone QR Scanner report styling engine.
 * Ensures partner-chosen letterhead, lab Invoice (Designed) header/footer/signature,
 * Page Setup margins/typography/toggles, and live regenerated QR code match 1:1.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.rxPartnerReportStyle = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var FONT_MAP = {
    a: 'Arial, Helvetica, sans-serif',
    s: "'Segoe UI', Arial, sans-serif",
    r: "Roboto, Arial, sans-serif",
    g: "Georgia, 'Times New Roman', serif",
    t: "'Times New Roman', Times, serif",
    c: "Calibri, Arial, sans-serif",
    v: "Verdana, Arial, sans-serif"
  };

  function safeNum(val, fallback, min, max) {
    var n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function fontKeyFromFamily(ff) {
    var s = String(ff || '').toLowerCase();
    if (s.indexOf('segoe') >= 0) return 's';
    if (s.indexOf('roboto') >= 0) return 'r';
    if (s.indexOf('georgia') >= 0) return 'g';
    if (s.indexOf('times') >= 0) return 't';
    if (s.indexOf('calibri') >= 0) return 'c';
    if (s.indexOf('verdana') >= 0) return 'v';
    return 'a';
  }

  function getPartnerTemplates(partner) {
    if (!partner || !partner.letterheadEnabled) return [];
    var list = Array.isArray(partner.letterheadFiles) ? partner.letterheadFiles.slice() : [];
    if (list.length === 0 && partner.letterheadDataUrl) {
      list.push({
        id: 'primary',
        name: (partner.partnerName || 'Partner') + ' Letterhead',
        dataUrl: partner.letterheadDataUrl,
        topMarginMm: Math.round((Number(partner.letterheadHeaderCm) || 3.5) * 10),
        bottomMarginMm: Math.round((Number(partner.letterheadFooterCm) || 2.0) * 10),
        leftMarginMm: 8,
        rightMarginMm: 8
      });
    }
    return list.filter(function (f) { return f && f.dataUrl; });
  }

  function findTemplate(partner, lhParam) {
    var tpls = getPartnerTemplates(partner);
    if (tpls.length === 0) return { tpl: null, index: -1 };
    var key = String(lhParam || '');
    for (var i = 0; i < tpls.length; i++) {
      if (String(tpls[i].id) === key || String(i) === key) {
        return { tpl: tpls[i], index: i };
      }
    }
    return { tpl: tpls[0], index: 0 };
  }

  function buildReportShareUrl(opts) {
    var origin = String(opts.origin || 'https://report-x-lab.web.app').replace(/\/+$/, '');
    var token = String(opts.token || '');
    var base = origin + '/?t=' + encodeURIComponent(token);
    if (!opts.partnerCode) return base;
    var mode = opts.mode || 'designed';
    var lhKey = mode === 'designed' ? 'designed' : String(opts.templateIndex >= 0 ? opts.templateIndex : (opts.templateId || '0'));
    var parts = [
      'p=' + encodeURIComponent(opts.partnerCode),
      'lh=' + encodeURIComponent(lhKey)
    ];

    var ps = opts.pageSetup || {};
    var def = opts.defaults || {};
    if (ps.topMm !== undefined && ps.bottomMm !== undefined && ps.leftMm !== undefined && ps.rightMm !== undefined) {
      var changedM =
        Number(ps.topMm) !== Number(def.topMm) ||
        Number(ps.bottomMm) !== Number(def.bottomMm) ||
        Number(ps.leftMm) !== Number(def.leftMm) ||
        Number(ps.rightMm) !== Number(def.rightMm);
      if (changedM) {
        parts.push(
          'm=' +
            Math.round(safeNum(ps.topMm, 10, 0, 120)) + ',' +
            Math.round(safeNum(ps.bottomMm, 10, 0, 120)) + ',' +
            Math.round(safeNum(ps.leftMm, 8, 0, 60)) + ',' +
            Math.round(safeNum(ps.rightMm, 8, 0, 60))
        );
      }
    }
    if (ps.fontSizePx !== undefined && Number(ps.fontSizePx) !== Number(def.fontSizePx || 0)) {
      var fsVal = Math.round(safeNum(ps.fontSizePx, 11, 8, 16));
      if (fsVal !== 11) parts.push('fs=' + fsVal);
    }
    if (ps.lineSpacing !== undefined && Number(ps.lineSpacing) !== Number(def.lineSpacing || 0)) {
      var lsVal = Math.round(safeNum(ps.lineSpacing, 1.35, 1.0, 2.0) * 100) / 100;
      if (Math.abs(lsVal - 1.35) > 0.01) parts.push('ls=' + lsVal);
    }
    if (ps.fontFamily) {
      var fk = fontKeyFromFamily(ps.fontFamily);
      if (fk !== 'a') parts.push('ff=' + fk);
    }
    if (mode === 'designed') {
      if (ps.showSignature === false) parts.push('s=0');
      if (ps.showSignature === true) parts.push('s=1');
      if (ps.showHeader === false) parts.push('hd=0');
      if (ps.showFooter === false) parts.push('ft=0');
    }
    if (ps.showReferer === false) parts.push('rf=0');
    if (ps.showDoctor === false) parts.push('dr=0');
    if (ps.showTimes === false) parts.push('tm=0');
    if (ps.showWatermark === false) parts.push('wm=0');
    return base + '&' + parts.join('&');
  }

  function parsePageSetupFromParams(searchParams) {
    var out = {};
    var mRaw = searchParams.get('m');
    if (mRaw) {
      var nums = mRaw.split(',');
      if (nums.length === 4) {
        out.topMm = Math.round(safeNum(nums[0], 30, 0, 120));
        out.bottomMm = Math.round(safeNum(nums[1], 20, 0, 120));
        out.leftMm = Math.round(safeNum(nums[2], 8, 0, 60));
        out.rightMm = Math.round(safeNum(nums[3], 8, 0, 60));
      }
    }
    var fs = searchParams.get('fs');
    if (fs) out.fontSizePx = Math.round(safeNum(fs, 11, 8, 16));
    var ls = searchParams.get('ls');
    if (ls) out.lineSpacing = safeNum(ls, 1.35, 1.0, 2.0);
    var ff = searchParams.get('ff');
    if (ff && FONT_MAP[ff]) out.fontFamily = FONT_MAP[ff];
    if (searchParams.get('s') === '0') out.showSignature = false;
    if (searchParams.get('s') === '1') out.showSignature = true;
    if (searchParams.get('hd') === '0') out.showHeader = false;
    if (searchParams.get('ft') === '0') out.showFooter = false;
    if (searchParams.get('rf') === '0') out.showReferer = false;
    if (searchParams.get('dr') === '0') out.showDoctor = false;
    if (searchParams.get('tm') === '0') out.showTimes = false;
    if (searchParams.get('wm') === '0') out.showWatermark = false;
    return out;
  }

  function stripBgImg(html) {
    return String(html || '').replace(/<img\b[^>]*class=["'][^"']*rx-lh-ref-bg[^"']*["'][^>]*\/?>/gi, '');
  }

  function stripDivByClass(html, className) {
    // Handles balanced nested <div> blocks matching a specific top-level class name
    var src = String(html || '');
    var markerRe = new RegExp('<div\\b[^>]*class=["\'][^"\']*\\b' + className + '\\b[^"\']*["\'][^>]*>', 'i');
    var safety = 0;
    while (safety++ < 12) {
      var m = markerRe.exec(src);
      if (!m) break;
      var start = m.index;
      var depth = 0;
      var tagRe = /<\/?div\b[^>]*>/gi;
      tagRe.lastIndex = start;
      var tm;
      var end = -1;
      while ((tm = tagRe.exec(src)) !== null) {
        if (tm[0].charAt(1) === '/') {
          depth--;
          if (depth === 0) {
            end = tm.index + tm[0].length;
            break;
          }
        } else {
          depth++;
        }
      }
      if (end === -1) break;
      src = src.slice(0, start) + src.slice(end);
    }
    return src;
  }

  function replaceQrSvg(html, qrUrl, renderQrFn) {
    if (!qrUrl || typeof renderQrFn !== 'function') return html;
    var freshSvg;
    try {
      freshSvg = renderQrFn(qrUrl, 82);
    } catch (_) {
      return html;
    }
    // Primary: semantic .rx-qr-wrap added in v1.9.1
    if (/class=["'][^"']*rx-qr-wrap[^"']*["']/i.test(html)) {
      return html.replace(
        /(<div\b[^>]*class=["'][^"']*rx-qr-wrap[^"']*["'][^>]*>)[\s\S]*?(<\/div>\s*<\/div>)/i,
        '$1<div>' + freshSvg + '$2'
      );
    }
    // Fallback for already-synced v1.8.x / v1.9.0 publicReports HTML (replace 82x82 QR SVG)
    return html.replace(
      /<svg\b[^>]*width=["']82["'][^>]*height=["']82["'][^>]*>[\s\S]*?<\/svg>/gi,
      freshSvg
    );
  }

  function hideMetaRowsByLabel(html, labels) {
    var out = html;
    for (var i = 0; i < labels.length; i++) {
      var escaped = labels[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var rowRe = new RegExp('<tr\\b[^>]*>\\s*<td\\b[^>]*>\\s*' + escaped + '\\s*<\\/td>[\\s\\S]*?<\\/tr>', 'gi');
      out = out.replace(rowRe, '');
    }
    return out;
  }

  function applyReportStyleAndQr(baseHtml, opts) {
    var html = String(baseHtml || '');
    if (!html) return '';
    var mode = opts.mode || 'designed';
    var ps = opts.pageSetup || {};
    var keepBg = Boolean(opts.keepBgInPrint);
    var partner = opts.partner || null;
    var designed = opts.designedAssets || {};
    var extraCss = [];

    if (mode === 'partner' && opts.template && opts.template.dataUrl) {
      var tpl = opts.template;
      html = stripBgImg(html);
      var defTop = Number.isFinite(Number(tpl.topMarginMm)) ? Number(tpl.topMarginMm) : Math.round(((partner && partner.letterheadHeaderCm) || 3.5) * 10);
      var defBot = Number.isFinite(Number(tpl.bottomMarginMm)) ? Number(tpl.bottomMarginMm) : Math.round(((partner && partner.letterheadFooterCm) || 2.0) * 10);
      var defLeft = Number.isFinite(Number(tpl.leftMarginMm)) ? Number(tpl.leftMarginMm) : 8;
      var defRight = Number.isFinite(Number(tpl.rightMarginMm)) ? Number(tpl.rightMarginMm) : 8;

      var topMm = Math.round(safeNum(ps.topMm, defTop, 0, 120));
      var botMm = Math.round(safeNum(ps.bottomMm, defBot, 0, 120));
      var leftMm = Math.round(safeNum(ps.leftMm, defLeft, 0, 60));
      var rightMm = Math.round(safeNum(ps.rightMm, defRight, 0, 60));

      extraCss.push('.rx-lab-header,.rx-page-footer,.rx-sig-block{display:none !important;}');
      extraCss.push('body{background:#fff !important;margin:0 !important;}');
      extraCss.push('.rx-repeat-head{display:table-header-group;}.rx-repeat-foot{display:table-footer-group;}');
      extraCss.push('.sheet{position:relative;z-index:1;padding:' + topMm + 'mm ' + rightMm + 'mm ' + botMm + 'mm ' + leftMm + 'mm !important;}');
      if (keepBg) {
        // Digital PDF/QR view keeps full-bleed background image and uses non-collapsing block div spacers on every page.
        extraCss.push('@page{size:A4 portrait;margin:0;}');
        html = html.replace(/<tfoot\b[^>]*>\s*<tr\b[^>]*class=["'][^"']*lh-print-spacer[^"']*["'][^>]*>[\s\S]*?<\/tr>\s*<\/tfoot>/gi, '');
        html = html.replace(/<tr\b[^>]*class=["'][^"']*lh-print-spacer[^"']*["'][^>]*>[\s\S]*?<\/tr>/gi, '');
        var topSpacer = '<tr class="lh-print-spacer"><td style="padding:0;border:0;"><div style="height:' + topMm + 'mm;line-height:0;font-size:0;">&nbsp;</div></td></tr>';
        var botSpacer = '<tfoot class="rx-repeat-foot"><tr class="lh-print-spacer"><td style="padding:0;border:0;"><div style="height:' + botMm + 'mm;line-height:0;font-size:0;">&nbsp;</div></td></tr></tfoot>';
        html = html.replace(/(<thead\b[^>]*class=["'][^"']*rx-repeat-head[^"']*["'][^>]*>)/gi, '$1' + topSpacer);
        html = html.replace(/(<\/thead>)/gi, '$1' + botSpacer);
        extraCss.push('.lh-print-spacer{display:none;}');
        extraCss.push('@media print{.sheet{padding:0 !important;}.lh-print-spacer{display:table-row !important;}.lh-print-cell{padding:0 ' + rightMm + 'mm 0 ' + leftMm + 'mm !important;}}');
      } else {
        // Physical print on pre-printed stationery enforces native @page margins strictly on Page 1, Page 2, and every page after.
        extraCss.push('@page{size:A4 portrait;margin:' + topMm + 'mm ' + rightMm + 'mm ' + botMm + 'mm ' + leftMm + 'mm;}');
        extraCss.push('.lh-print-spacer{display:none !important;}');
        extraCss.push('@media print{.sheet{padding:0 !important;}.lh-print-spacer{display:none !important;}.lh-print-cell{padding:0 !important;}.rx-lh-ref-bg{display:none !important;}}');
      }
      var bgImg = '<img class="rx-lh-ref-bg" src="' + tpl.dataUrl + '" alt="Partner Letterhead" style="position:fixed;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;z-index:0;" />';
      html = html.replace(/<body([^>]*)>/i, '<body$1>' + bgImg);
    } else {
      // Invoice (Designed) — ALWAYS use the lab's exact designed header, bottom lines footer, signature & margins!
      html = stripBgImg(html);
      var dm = designed.designedMargins || {};
      var dTop = Math.round(safeNum(ps.topMm, dm.topMm !== undefined ? dm.topMm : 6, 0, 60));
      var dBot = Math.round(safeNum(ps.bottomMm, dm.bottomMm !== undefined ? dm.bottomMm : 6, 0, 60));
      var dLeft = Math.round(safeNum(ps.leftMm, dm.leftMm !== undefined ? dm.leftMm : 8, 0, 45));
      var dRight = Math.round(safeNum(ps.rightMm, dm.rightMm !== undefined ? dm.rightMm : 8, 0, 45));

      var hasDesignedHeader = Boolean(designed.designedHeaderHtml && String(designed.designedHeaderHtml).trim());
      var hasDesignedFooter = Boolean(designed.designedFooterHtml && String(designed.designedFooterHtml).trim());
      var hasDesignedSig = Boolean(designed.designedSignatureHtml && String(designed.designedSignatureHtml).trim());

      if (hasDesignedHeader) {
        html = stripDivByClass(html, 'rx-lab-header');
        if (ps.showHeader !== false) {
          // Inject designed header right inside each visit table header cell before patient meta box (or top of .sheet)
          if (/<tr\b[^>]*>\s*<td\b[^>]*class=["'][^"']*lh-print-cell/i.test(html)) {
            html = html.replace(
              /(<tr\b[^>]*>\s*<td\b[^>]*class=["'][^"']*lh-print-cell[^"']*["'][^>]*>)/i,
              '$1' + designed.designedHeaderHtml
            );
          } else {
            html = html.replace(/<div class="sheet">/i, '<div class="sheet">' + designed.designedHeaderHtml);
          }
        }
      } else if (ps.showHeader === false) {
        extraCss.push('.rx-lab-header{display:none !important;}');
      }

      if (hasDesignedFooter) {
        html = stripDivByClass(html, 'rx-page-footer');
        if (ps.showFooter !== false) {
          if (/<\/div>\s*<\/body>/i.test(html)) {
            html = html.replace(/(<\/div>\s*<\/div>\s*<\/body>)/i, designed.designedFooterHtml + '$1');
          }
        }
      } else if (ps.showFooter === false) {
        extraCss.push('.rx-page-footer{display:none !important;}');
      }

      if (hasDesignedSig) {
        html = stripDivByClass(html, 'rx-sig-block');
        if (ps.showSignature !== false) {
          if (hasDesignedFooter && ps.showFooter !== false && /rx-designed-footer/i.test(html)) {
            html = html.replace(/<div class="rx-page-footer rx-designed-footer"/i, designed.designedSignatureHtml + '<div class="rx-page-footer rx-designed-footer"');
          } else {
            html = html.replace(/(<\/div>\s*<\/div>\s*<\/body>)/i, designed.designedSignatureHtml + '$1');
          }
        }
      } else if (ps.showSignature === false) {
        extraCss.push('.rx-sig-block{display:none !important;}');
      }

      extraCss.push('.lh-print-spacer{display:none !important;}');
      extraCss.push('@page{size:A4 portrait;margin:' + dTop + 'mm ' + dRight + 'mm ' + dBot + 'mm ' + dLeft + 'mm;}');
      extraCss.push('.sheet{padding:' + dTop + 'mm ' + dRight + 'mm ' + dBot + 'mm ' + dLeft + 'mm !important;display:flex;flex-direction:column;min-height:297mm;}');
      extraCss.push('.visit-block{display:flex;flex-direction:column;justify-content:space-between;min-height:' + Math.max(150, 297 - dTop - dBot) + 'mm;flex:1;}');
      extraCss.push('@media print{.sheet{padding:0 !important;min-height:auto;}.rx-lh-ref-bg{display:none !important;}}');
    }

    // Typography overrides from Partner Page Setup
    if (ps.fontFamily) {
      extraCss.push('body,.sheet{font-family:' + ps.fontFamily + ' !important;}');
    }
    if (ps.fontSizePx !== undefined && Number(ps.fontSizePx) >= 8 && Number(ps.fontSizePx) <= 16) {
      extraCss.push('body,.sheet{font-size:' + Math.round(Number(ps.fontSizePx)) + 'px !important;}');
    }
    if (ps.lineSpacing !== undefined && Number(ps.lineSpacing) >= 1.0 && Number(ps.lineSpacing) <= 2.0) {
      extraCss.push('body,.sheet,td,p{line-height:' + Number(ps.lineSpacing).toFixed(2) + ' !important;}');
    }

    // Visibility toggles
    if (ps.showReferer === false) {
      extraCss.push('.rx-meta-referer{display:none !important;}');
      html = hideMetaRowsByLabel(html, ['Refer By']);
    }
    if (ps.showDoctor === false) {
      extraCss.push('.rx-meta-doctor{display:none !important;}');
      html = hideMetaRowsByLabel(html, ['Doctor Name']);
    }
    if (ps.showTimes === false) {
      extraCss.push('.rx-meta-times{display:none !important;}');
      html = hideMetaRowsByLabel(html, ['Collected on', 'Reported on']);
    }
    if (ps.showWatermark === false) {
      extraCss.push('.rx-watermark{display:none !important;}');
    }

    // Crisp jet-black print ink for every printer (preserves abnormal flag colors, watermarks & designed header/footer colors)
    extraCss.push('html,body,*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;}');
    extraCss.push('@media print{html,body{color:#000000 !important;background:#ffffff !important;}.rx-meta-box,.rx-meta-box td,.rx-visit-table tbody td,.rx-visit-table thead th,.rx-method-text,.rx-note-text,.rx-remarks-box,.rx-plain-box,.rx-end-marker,.rx-sig-block,.rx-sig-block div,.rx-page-footer:not(.rx-designed-footer),.rx-page-footer:not(.rx-designed-footer) span,.rx-rich-content,.rx-rich-content td,.rx-rich-content th,.rx-rich-content p,.rx-rich-content li{color:#000000 !important;}.rx-meta-box td,.rx-visit-table tbody td,.rx-norm-val,.rx-plain-box,.rx-remarks-box,.rx-note-text,.rx-method-text,.rx-rich-content td,.rx-rich-content p,.rx-rich-content li{font-weight:500;}.rx-norm-val{font-weight:500 !important;color:#000000 !important;}.rx-visit-table thead th,.rx-col-head th,.rx-end-marker,strong,b{font-weight:800 !important;color:#000000 !important;}.rx-meta-box,.rx-plain-box,.rx-rich-content th,.rx-rich-content td{border-color:#000000 !important;}.rx-col-head{border-top:1.5px solid #000000 !important;border-bottom:1.5px solid #000000 !important;}}');

    if (extraCss.length > 0) {
      html = html.replace('</head>', '<style>' + extraCss.join('\n') + '</style></head>');
    }

    // Live QR SVG refresh so printed/on-screen QR code matches exact chosen letterhead & Page Setup!
    if (opts.qrUrl && typeof opts.renderQrSvg === 'function') {
      html = replaceQrSvg(html, opts.qrUrl, opts.renderQrSvg);
    }

    return html;
  }

  return {
    FONT_MAP: FONT_MAP,
    getPartnerTemplates: getPartnerTemplates,
    findTemplate: findTemplate,
    buildReportShareUrl: buildReportShareUrl,
    parsePageSetupFromParams: parsePageSetupFromParams,
    applyReportStyleAndQr: applyReportStyleAndQr,
    replaceQrSvg: replaceQrSvg
  };
});
