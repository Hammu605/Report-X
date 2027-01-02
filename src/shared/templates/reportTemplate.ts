import { formatAbnormalDisplay } from '../calculations';
import { renderCode128Svg, renderQrSvg } from '../codes';
import { QR_PORTAL_BASE_URL } from '../firebaseConfig';
import type { LabSettings, ReportPrintOptions, VisitDetail, VisitTestDetail } from '../types';
import {
  esc,
  formatDateTime,
  looksLikeRichHtml,
  parseInvoiceHeader,
  parseSignatories,
  resolvePageConfig,
  resolvePrintableTests,
  safeHexColor,
  safeNum,
  sanitizeFontFamily,
  sanitizeRichHtml,
  type ResolvedPageConfig,
} from './helpers';

function renderDesignedInvoiceLines(
  lines: Array<{
    text: string;
    fontSizePx: number;
    fontFamily?: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    align: 'left' | 'center' | 'right';
    color: string;
  }>,
  parallel2Col = false,
): string {
  const nonEmpty = lines.filter((l) => l.text.trim().length > 0);
  const rendered = nonEmpty.map(
    (line) =>
      `<div style="font-size:${line.fontSizePx}px;${line.fontFamily ? `font-family:${esc(line.fontFamily.replace(/['"]/g, ''))};` : ''}font-weight:${line.bold ? 700 : 400};font-style:${line.italic ? 'italic' : 'normal'};text-decoration:${line.underline ? 'underline' : 'none'};text-align:${line.align};color:${esc(line.color)};line-height:1.28;">${esc(line.text)}</div>`,
  );
  if (parallel2Col && rendered.length >= 2) {
    return `<div class="rx-footer-parallel-grid" style="display:grid;grid-template-columns:1fr 1fr;column-gap:14px;row-gap:2px;align-items:baseline;width:100%;">${rendered.join('')}</div>`;
  }
  return rendered.join('');
}

function renderDesignedInvoiceHeader(settings: LabSettings, accentColor: string): string {
  const cfg = parseInvoiceHeader(settings.invoiceHeaderJson);
  const logoUrl = (cfg?.logoImageDataUrl || settings.logoDataUrl || '').trim();
  if (!cfg || (!logoUrl && (!cfg.headerTexts || !cfg.headerTexts.some((l) => l.text.trim())))) {
    return renderLetterheadHeader(settings, accentColor);
  }
  return `
    <div class="rx-lab-header rx-designed-header" style="border-bottom:2px solid #0f172a;padding:${cfg.headerPaddingMm}mm;margin-bottom:10px;min-height:${cfg.headerHeightCm}cm;display:flex;flex-direction:${cfg.logoSide === 'right' ? 'row-reverse' : 'row'};align-items:center;justify-content:space-between;gap:12px;">
      ${
        logoUrl
          ? `<img src="${esc(logoUrl)}" alt="Lab Logo" style="max-height:${Math.round(Math.max(1.2, cfg.headerHeightCm) * 34)}px;max-width:190px;width:auto;object-fit:contain;" />`
          : ''
      }
      <div style="flex:1;">
        ${renderDesignedInvoiceLines(cfg.headerTexts)}
      </div>
    </div>
  `;
}

function renderDesignedInvoiceFooter(settings: LabSettings, pageLabel: string): string {
  const cfg = parseInvoiceHeader(settings.invoiceHeaderJson);
  const footerLines = (cfg?.footerTexts ?? []).filter((l) => l.text.trim().length > 0);
  const padMm = cfg?.footerPaddingMm ?? 2;
  const minHCm = cfg?.footerHeightCm ?? 0;
  const pageNumBadge =
    settings.showPageNumbers !== false
      ? `<div style="text-align:right;font-size:9px;color:#475569;margin-top:2px;">${esc(pageLabel)}</div>`
      : '';
  if (footerLines.length === 0) {
    const fallbackLeft = (settings.footerText ?? '').trim() || `${settings.labName} — End of Report`;
    const fallbackRight = (settings.footerRightText ?? '').trim();
    return `<div class="rx-page-footer rx-designed-footer" style="margin-top:8px;border-top:1.5px solid #0f172a;padding-top:4px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:9.5px;color:#334155;">
      <span>${esc(fallbackLeft)}</span>
      <span style="text-align:right;">${fallbackRight ? esc(fallbackRight) : ''}${
        settings.showPageNumbers !== false ? `${fallbackRight ? ' • ' : ''}${esc(pageLabel)}` : ''
      }</span>
    </div>`;
  }
  const heightRule = minHCm > 0 ? `min-height:${minHCm}cm;` : '';
  return `<div class="rx-page-footer rx-designed-footer" style="margin-top:8px;border-top:1.5px solid #0f172a;padding:${padMm}mm;${heightRule}display:flex;flex-direction:column;justify-content:flex-end;gap:2px;">
    ${renderDesignedInvoiceLines(footerLines, true)}
    ${pageNumBadge}
  </div>`;
}

export function renderDesignedInvoiceHeaderHtml(settings: LabSettings): string {
  return renderDesignedInvoiceHeader(settings, safeHexColor(settings.accentColor, '#1e4fc2'));
}

export function renderDesignedInvoiceFooterHtml(settings: LabSettings, pageLabel = 'Page 1 of 1'): string {
  return renderDesignedInvoiceFooter(settings, pageLabel);
}

export function renderDesignedSignatureHtml(settings: LabSettings): string {
  return renderSignatureBlock(settings, true, {
    showSignature: true,
    showDoctorSignature: true,
    showTechSignature: true,
    letterheadMode: 'designed',
  });
}

export function resolveDesignedInvoiceMargins(settings: LabSettings): {
  topMm: number;
  bottomMm: number;
  leftMm: number;
  rightMm: number;
} {
  const inv = parseInvoiceHeader(settings.invoiceHeaderJson);
  return {
    topMm: inv?.pageTopMarginMm ?? 6,
    bottomMm: inv?.pageBottomMarginMm ?? 6,
    leftMm: inv?.pageLeftMarginMm ?? 8,
    rightMm: inv?.pageRightMarginMm ?? 8,
  };
}

function renderLetterheadHeader(settings: LabSettings, accentColor: string): string {
  const style = settings.headerStyle ?? 'classic_split';
  const nablLine = settings.nablNumber
    ? `<div style="font-size:10px;font-weight:700;color:${accentColor};margin-top:2px;">NABL / Reg No: ${esc(settings.nablNumber)}</div>`
    : '';
  const logoHtml = settings.logoDataUrl
    ? `<img src="${esc(settings.logoDataUrl)}" alt="Lab Logo" style="height:56px;max-width:120px;object-fit:contain;" />`
    : `<div style="width:48px;height:48px;border-radius:10px;background:${accentColor};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;">RX</div>`;

  if (settings.bannerDataUrl || style === 'custom_banner') {
    if (settings.bannerDataUrl) {
    return `
      <div class="rx-lab-header" style="margin-bottom:10px;">
        <img src="${esc(settings.bannerDataUrl)}" alt="${esc(settings.labName)}" style="width:100%;max-height:115px;object-fit:contain;display:block;" />
        ${settings.nablNumber ? `<div style="text-align:right;font-size:10px;font-weight:700;color:${accentColor};margin-top:2px;">NABL / Reg No: ${esc(settings.nablNumber)}</div>` : ''}
        <div style="border-top:2.5px solid ${accentColor};border-bottom:1px solid ${accentColor};height:4px;margin-top:5px;"></div>
      </div>
    `;
    }
  }

  if (style === 'centered') {
    const contacts = [settings.address, settings.phones ? `Ph: ${settings.phones}` : '', settings.email]
      .filter(Boolean)
      .map((c) => esc(c))
      .join(' • ');
    return `
      <div class="rx-lab-header" style="text-align:center;padding-bottom:10px;border-bottom:2.5px solid ${accentColor};margin-bottom:10px;">
        <div style="display:flex;justify-content:center;align-items:center;gap:12px;">
          ${settings.logoDataUrl ? logoHtml : ''}
          <div>
            <div style="font-size:22px;font-weight:800;color:${accentColor};letter-spacing:-0.3px;line-height:1.1;">${esc(settings.labName)}</div>
            ${settings.tagline ? `<div style="font-size:10px;font-weight:600;color:#475569;margin-top:3px;letter-spacing:0.6px;text-transform:uppercase;">${esc(settings.tagline)}</div>` : ''}
          </div>
        </div>
        ${contacts ? `<div style="font-size:10.5px;color:#334155;margin-top:5px;">${contacts}</div>` : ''}
        ${nablLine}
      </div>
    `;
  }

  if (style === 'minimal') {
    return `
      <div class="rx-lab-header" style="display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:8px;border-bottom:1.5px solid ${accentColor};margin-bottom:10px;">
        <div>
          <div style="font-size:18px;font-weight:800;color:${accentColor};line-height:1.1;">${esc(settings.labName)}</div>
          ${nablLine}
        </div>
        <div style="text-align:right;font-size:10px;color:#475569;">
          ${settings.phones ? `<span>Ph: ${esc(settings.phones)}</span>` : ''}
          ${settings.email ? `<span style="margin-left:8px;">${esc(settings.email)}</span>` : ''}
        </div>
      </div>
    `;
  }

  return `
    <div class="rx-lab-header" style="padding-bottom:7px;margin-bottom:10px;border-bottom:1px solid ${accentColor};box-shadow:0 -3px 0 0 ${accentColor} inset;">
      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:7px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${logoHtml}
          <div>
            <div style="font-size:22px;font-weight:800;color:${accentColor};letter-spacing:-0.3px;line-height:1.1;">${esc(settings.labName)}</div>
            ${settings.tagline ? `<div style="font-size:10px;font-weight:600;color:#334155;margin-top:3px;letter-spacing:0.6px;text-transform:uppercase;">${esc(settings.tagline)}</div>` : ''}
            ${nablLine}
          </div>
        </div>
        <div style="text-align:right;font-size:11px;color:#1e293b;line-height:1.45;max-width:250px;">
          ${settings.address ? `<div><strong>Addr:</strong> ${esc(settings.address)}</div>` : ''}
          ${settings.phones ? `<div><strong>Ph:</strong> ${esc(settings.phones)}</div>` : ''}
          ${settings.email ? `<div><strong>Email:</strong> ${esc(settings.email)}</div>` : ''}
          ${settings.website ? `<div><strong>Web:</strong> ${esc(settings.website)}</div>` : ''}
        </div>
      </div>
      <div style="border-top:2.5px solid ${accentColor};height:2px;"></div>
    </div>
  `;
}

function renderPatientMetaBox(
  detail: VisitDetail,
  settings: LabSettings,
  firstCollectedAt?: string | null,
  firstReportedAt?: string | null,
  hideRefererName = false,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const showQr = settings.showQrCode !== false;
  const showBarcode = settings.showBarcode !== false;
  const showTimes = settings.showCollectedReportedTimes !== false;
  const qrPayload = detail.reportToken
    ? `${QR_PORTAL_BASE_URL}/?t=${detail.reportToken}`
    : `REPORT-X|UID:${p.uid}|INV:${detail.invoiceNo}`;
  const qrSvg = showQr ? renderQrSvg(qrPayload, 82) : '';
  const barcodeSvg = showBarcode ? renderCode128Svg(p.uid, { height: 34, showText: false, barWidth: 1.15 }) : '';

  return `
    <div class="rx-meta-box" style="border:1.2px solid #000000;border-radius:4px;padding:8px 10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;background:#ffffff;color:#000000;">
      <table style="font-size:inherit;border-collapse:collapse;width:44%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:88px;">Name</td><td>: <strong>${esc(fullName)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Age/Gender</td><td>: ${esc(p.age)} ${esc(p.ageUnit)} / ${esc(p.gender)}</td></tr>
        ${hideRefererName ? '' : `<tr class="rx-meta-referer"><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Refer By</td><td>: ${esc(detail.refererName || 'SELF')}</td></tr>`}
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Mobile</td><td>: ${esc(p.mobile || '-')}</td></tr>
        <tr class="rx-meta-doctor"><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Doctor Name</td><td>: ${esc(detail.doctorName || '-')}</td></tr>
      </table>
      ${showQr ? `<div class="rx-qr-wrap" style="display:flex;align-items:center;gap:6px;"><div>${qrSvg}</div></div>` : ''}
      <table style="font-size:inherit;border-collapse:collapse;width:36%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:86px;">Patient UID</td><td>: <strong>${esc(p.uid)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Booked on</td><td>: ${esc(formatDateTime(detail.visitDate))}</td></tr>
        ${showTimes ? `<tr class="rx-meta-times"><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Collected on</td><td>: ${esc(formatDateTime(firstCollectedAt ?? detail.visitDate))}</td></tr>` : ''}
        ${showTimes ? `<tr class="rx-meta-times"><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Reported on</td><td>: ${esc(formatDateTime(firstReportedAt ?? detail.visitDate))}</td></tr>` : ''}
      </table>
      ${
        showBarcode
          ? `<div style="min-height:115px;width:42px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><div style="transform:rotate(-90deg);transform-origin:center;">${barcodeSvg}</div></div>`
          : ''
      }
    </div>
  `;
}

function renderPlainTextBody(raw: string): string {
  return (raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .map((line) => {
      if (!line) return '<div style="height:6px;"></div>';
      const formatted = esc(line).replace(/\*\*([^*\r\n]+)\*\*/g, '<strong>$1</strong>');
      return `<div style="margin-bottom:4px;">${formatted}</div>`;
    })
    .join('');
}

function renderRichOrPlain(raw: string): string {
  const txt = (raw || '').trim();
  if (!txt) return '';
  if (looksLikeRichHtml(txt)) {
    return `<div class="rx-rich-content">${sanitizeRichHtml(txt)}</div>`;
  }
  return renderPlainTextBody(txt);
}

function renderDepartmentHeading(
  vt: VisitTestDetail,
  cfg: ResolvedPageConfig,
  showDepartmentHeader: boolean,
): string {
  if (!showDepartmentHeader || !vt.category?.trim()) return '';
  const cat = vt.category.trim().toUpperCase();
  const title = ((vt.nameOnReport ?? '').trim() || vt.groupName).trim().toUpperCase();
  if (cat === title) return '';
  return `<div style="text-align:center;font-size:calc(${cfg.fontSizeCss} + 2.5px);font-weight:800;text-decoration:underline;letter-spacing:0.4px;color:#000000;margin:6px 0 3px 0;break-after:avoid;page-break-after:avoid;">${esc(cat)}</div>`;
}

function renderTestGroupTable(
  vt: VisitTestDetail,
  cfg: ResolvedPageConfig,
  settings: LabSettings,
  showTestMethod: boolean,
  opts?: { omitTableHeader?: boolean; showDepartmentHeader?: boolean },
): string {
  const displayTitle = (vt.nameOnReport ?? '').trim() || vt.groupName;
  const deptHtml = renderDepartmentHeading(vt, cfg, opts?.showDepartmentHeader !== false);
  const methodHtml =
    showTestMethod && vt.defaultMethod
      ? `<div class="rx-method-text" style="font-size:0.85em;font-weight:500;color:#000000;text-align:center;margin-bottom:3px;">Method: ${esc(vt.defaultMethod)}</div>`
      : '';
  const remarksHtml = vt.remarks?.trim()
    ? `<div class="rx-remarks-box" style="margin-top:8px;padding:6px 8px;background:#f8fafc;border-left:3px solid ${cfg.accentColor};font-size:0.95em;color:#000000;break-inside:avoid;page-break-inside:avoid;"><strong>Remarks / Impression:</strong> ${looksLikeRichHtml(vt.remarks) ? renderRichOrPlain(vt.remarks) : esc(vt.remarks)}</div>`
    : '';

  if (vt.reportType === 'PLAIN_TEXT') {
    const content = (vt.plainTextContent ?? '').trim() || '-';
    return `
      <div style="margin-bottom:14px;">
        ${deptHtml}
        <div style="text-align:center;padding:4px 4px 4px 4px;font-size:calc(${cfg.fontSizeCss} + 1.5px);font-weight:800;text-decoration:underline;color:#000000;break-after:avoid;page-break-after:avoid;">
          ${esc(displayTitle)}${methodHtml}
        </div>
        <div class="rx-plain-box" style="padding:8px 10px;border:1.2px solid #000000;border-radius:4px;background:#ffffff;color:#000000;line-height:${cfg.lineHeightCss};">
          ${renderRichOrPlain(content)}
        </div>
        ${remarksHtml}
      </div>
    `;
  }

  let lastHeading = '';
  const rowsHtml = vt.results
    .map((r) => {
      let headingRow = '';
      if (r.sectionHeading && r.sectionHeading !== lastHeading) {
        lastHeading = r.sectionHeading;
        headingRow = `<tr style="break-after:avoid;page-break-after:avoid;"><td colspan="4" style="padding:7px 4px 3px 4px;font-weight:700;font-size:${cfg.fontSizeCss};text-decoration:underline;color:#000000;break-after:avoid;page-break-after:avoid;">${esc(r.sectionHeading)}</td></tr>`;
      }
      if (r.isSectionLabel) {
        return `${headingRow}<tr class="rx-section-label-row" style="break-after:avoid;page-break-after:avoid;"><td colspan="4" style="padding:7px 6px 3px 6px;font-weight:700;font-size:${cfg.fontSizeCss};text-decoration:underline;color:#000000;">${esc(r.parameterName)}</td></tr>`;
      }
      const abn = formatAbnormalDisplay(
        r.flag,
        settings.abnormalValueStyle,
        settings.abnormalSymbolStyle,
        settings.abnormalColorScheme,
      );
      const isAbnormal = r.flag !== 'normal';
      const flagBadge = abn.symbol
        ? ` <span class="rx-abn-flag" style="color:${abn.color};font-size:0.88em;font-weight:800;">${esc(abn.symbol)}</span>`
        : '';
      const noteHtml = r.note ? `<div class="rx-note-text" style="font-size:0.86em;color:#000000;margin-top:1px;">Note: ${esc(r.note)}</div>` : '';
      const interpSafe = r.interpretationHtml?.trim() ? sanitizeRichHtml(r.interpretationHtml) : '';
      const interpRow = interpSafe
        ? `<tr style="break-inside:avoid;page-break-inside:avoid;"><td colspan="4" style="padding:3px 10px 6px 14px;font-size:0.88em;color:#000000;background:#f8fafc;border-left:2.5px solid #000000;">${interpSafe}</td></tr>`
        : '';
      return `
        ${headingRow}
        <tr style="break-inside:avoid;page-break-inside:avoid;">
          <td style="padding:${cfg.rowPadY} 6px;color:#000000;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.parameterName)}${noteHtml}</td>
          <td style="padding:${cfg.rowPadY} 6px;vertical-align:top;line-height:${cfg.lineHeightCss};"><span class="${isAbnormal ? 'rx-abn-val' : 'rx-norm-val'}" style="font-weight:${abn.fontWeight};color:${abn.color};text-decoration:${abn.textDecoration};">${esc(r.value || '-')}</span>${flagBadge}</td>
          <td style="padding:${cfg.rowPadY} 6px;color:#000000;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.unit)}</td>
          <td style="padding:${cfg.rowPadY} 6px;color:#000000;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.refDisplay)}</td>
        </tr>
        ${interpRow}
      `;
    })
    .join('');

  const dividerHtml = opts?.omitTableHeader
    ? '<div style="border-top:1px solid #000000;margin:8px 0 4px 0;"></div>'
    : '';
  const theadHtml = opts?.omitTableHeader
    ? ''
    : `<thead>
          <tr class="rx-col-head" style="background:#d1d5db;color:#000000;border-top:1.5px solid #000000;border-bottom:1.5px solid #000000;">
            <th style="text-align:left;padding:5px 6px;width:40%;font-weight:800;">Test Name</th>
            <th style="text-align:left;padding:5px 6px;width:20%;font-weight:800;">Observed Value</th>
            <th style="text-align:left;padding:5px 6px;width:15%;font-weight:800;">Unit</th>
            <th style="text-align:left;padding:5px 6px;width:25%;font-weight:800;">Reference Range</th>
          </tr>
        </thead>`;

  return `
    <div style="margin-bottom:12px;">
      ${dividerHtml}
      ${deptHtml}
      <table style="width:100%;border-collapse:collapse;">
        ${theadHtml}
        <tbody>
          <tr style="break-after:avoid;page-break-after:avoid;">
            <td colspan="4" style="text-align:center;padding:6px 4px 2px 4px;font-size:calc(${cfg.fontSizeCss} + 1.5px);font-weight:800;text-decoration:underline;color:#000000;break-after:avoid;page-break-after:avoid;">${esc(displayTitle)}${methodHtml}</td>
          </tr>
          ${rowsHtml}
        </tbody>
      </table>
      ${remarksHtml}
    </div>
  `;
}

function renderSingleSignature(
  name: string,
  qualification: string,
  signatureDataUrl: string,
  showImage: boolean,
  showNameTitle: boolean,
): string {
  const sigImg =
    showImage && signatureDataUrl
      ? `<img src="${esc(signatureDataUrl)}" alt="Signature" style="height:44px;max-width:150px;object-fit:contain;margin-bottom:2px;" />`
      : showNameTitle
        ? `<div style="height:34px;"></div>`
        : '';

  const textBlock = showNameTitle
    ? `<div style="border-top:1.2px solid #000000;padding-top:3px;font-size:11px;font-weight:800;color:#000000;">${esc(name)}</div>
       ${qualification ? `<div style="font-size:9.5px;color:#000000;white-space:pre-line;line-height:1.3;">${esc(qualification)}</div>` : ''}`
    : '';

  if (!sigImg && !textBlock) return '';

  return `
    <div style="text-align:center;min-width:150px;">
      ${sigImg}
      ${textBlock}
    </div>
  `;
}

function renderSignatureBlock(
  settings: LabSettings,
  letterhead: boolean,
  options?: Pick<
    ReportPrintOptions,
    'showSignature' | 'showDoctorSignature' | 'showTechSignature' | 'allowManualPlainSignature' | 'letterheadMode'
  >,
): string {
  const showDoctor = options?.showDoctorSignature !== undefined ? options.showDoctorSignature : Boolean(options?.showSignature);
  const showTech = options?.showTechSignature !== undefined ? options.showTechSignature : Boolean(options?.showSignature);
  if (!showDoctor && !showTech) return '';

  const isDesigned = options?.letterheadMode === 'designed';
  const allowPlainOverride = !letterhead && Boolean(options?.allowManualPlainSignature);
  const showImage =
    letterhead || isDesigned
      ? settings.signatureOnLetterhead !== false
      : settings.signatureOnPlain !== false || allowPlainOverride;
  const showNameTitle =
    letterhead || isDesigned
      ? settings.doctorNameOnLetterhead !== false
      : settings.doctorNameOnPlain !== false || allowPlainOverride;
  if (!showImage && !showNameTitle) return '';

  const sigMargin = 'margin-top:20px;padding-top:8px;break-inside:avoid;page-break-inside:avoid;';

  const signatories = parseSignatories(settings.signatoriesJson);
  if (signatories.length > 0 && (showDoctor || showTech)) {
    const filtered = signatories.filter((sig, idx) => {
      if (!isDesigned && letterhead && sig.hideOnLetterhead) return false;
      return idx === 0 ? showDoctor : showTech;
    });
    const cells = filtered
      .map((sig) =>
        renderSingleSignature(
          sig.title || settings.doctorName || 'Authorized Signatory',
          sig.subTitle,
          sig.signatureImageDataUrl,
          showImage,
          showNameTitle,
        ),
      )
      .filter(Boolean);
    if (cells.length === 0) return '';
    return `
      <div class="rx-sig-block" style="display:flex;justify-content:${cells.length === 1 ? 'flex-end' : 'space-between'};align-items:flex-end;gap:16px;${sigMargin}">
        ${cells.join('')}
      </div>
    `;
  }

  const primary = showDoctor
    ? renderSingleSignature(
        settings.doctorName || 'Authorized Signatory',
        settings.doctorQualification || '',
        settings.signatureDataUrl || '',
        showImage,
        showNameTitle,
      )
    : '';

  const techEnabled = Boolean(settings.dualSignatureEnabled) || options?.showTechSignature === true;
  if (techEnabled && showTech) {
    const secondary = renderSingleSignature(
      settings.techName || 'D.M.L.T.',
      settings.techQualification || '',
      settings.techSignatureDataUrl || '',
      showImage,
      showNameTitle,
    );
    if (primary && secondary) {
      return `
        <div class="rx-sig-block" style="display:flex;justify-content:space-between;align-items:flex-end;${sigMargin}">
          ${primary}
          ${secondary}
        </div>
      `;
    }
    return `
      <div class="rx-sig-block" style="display:flex;justify-content:flex-end;${sigMargin}">
        ${primary || secondary}
      </div>
    `;
  }

  if (!primary) return '';
  return `
    <div class="rx-sig-block" style="display:flex;justify-content:flex-end;${sigMargin}">
      ${primary}
    </div>
  `;
}

function buildDraftOverlayHtml(settings: LabSettings, active: boolean, showWatermark = true): string {
  if (!showWatermark || !active || settings.showDraftWatermark === false) return '';
  const opacity = safeNum(settings.watermarkOpacity, 0.08, 0.03, 0.3);
  return `<div class="rx-draft-watermark" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-32deg);font-size:52px;font-weight:900;letter-spacing:4px;color:#dc2626;opacity:${opacity};pointer-events:none;z-index:0;white-space:nowrap;">DRAFT / UNAPPROVED</div>`;
}

function renderReportSections(
  detail: VisitDetail,
  settings: LabSettings,
  options: ReportPrintOptions,
  cfg: ResolvedPageConfig,
  forcePageBreakFirst = false,
  keepLetterheadBgInPrint = false,
): { html: string; hasUnapproved: boolean } {
  const tests = resolvePrintableTests(detail, options);
  if (tests.length === 0) {
    return { html: '', hasUnapproved: false };
  }
  const hasUnapproved = tests.some((t) => !t.approved);
  const showWm = options.showWatermark !== false;
  const showTestMethod = settings.showTestMethod !== false;
  const showDeptHeader =
    options.showDepartmentHeader !== undefined
      ? options.showDepartmentHeader
      : settings.showDepartmentHeader !== false;
  const hideRefererName = Boolean(options.hideRefererName);
  const isDesigned = options.letterheadMode === 'designed';
  const headerHtml = isDesigned
    ? renderDesignedInvoiceHeader(settings, cfg.accentColor)
    : options.letterhead && !cfg.hasFullPageLetterhead
      ? renderLetterheadHeader(settings, cfg.accentColor)
      : '';
  const signatureHtml =
    options.showSignature || options.showDoctorSignature || options.showTechSignature
      ? renderSignatureBlock(settings, options.letterhead, options)
      : '';

  const footerText = (settings.footerText ?? '').trim() || `${settings.labName} — End of Report`;
  const footerRightText = (settings.footerRightText ?? '').trim();
  const allowBottomFooter = !options.hideFooter && (isDesigned || options.letterhead || Boolean(options.compactDigital)) && !cfg.hasFullPageLetterhead;
  const renderFooterBar = (pageLabel: string) =>
    isDesigned
      ? renderDesignedInvoiceFooter(settings, pageLabel)
      : `<div class="rx-page-footer" style="margin-top:10px;border-top:1.2px solid #000000;padding-top:5px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:9.5px;color:#000000;">
       <span>${esc(footerText)}</span>
       <span style="text-align:right;">${footerRightText ? esc(footerRightText) : ''}${
         settings.showPageNumbers !== false ? `${footerRightText ? ' • ' : ''}${esc(pageLabel)}` : ''
       }</span>
     </div>`;
  const footerHtml = allowBottomFooter
    ? renderFooterBar(options.layout === 'separate' ? 'Page 1 of 1' : `Invoice: ${detail.invoiceNo}`)
    : '';

  const useSpacerRows = cfg.hasFullPageLetterhead && keepLetterheadBgInPrint;
  const topSpacerRow = useSpacerRows
    ? `<tr class="lh-print-spacer"><td style="padding:0;border:0;"><div style="height: ${cfg.marginTopMm}mm;line-height:0;font-size:0;">&nbsp;</div></td></tr>`
    : '';
  const bottomSpacerFoot = useSpacerRows
    ? `<tfoot class="rx-repeat-foot"><tr class="lh-print-spacer"><td style="padding:0;border:0;"><div style="height: ${cfg.marginBottomMm}mm;line-height:0;font-size:0;">&nbsp;</div></td></tr></tfoot>`
    : '';
  const endMarkerHtml =
    '<div class="rx-end-marker" style="text-align:center;font-size:10px;font-weight:800;letter-spacing:1px;color:#000000;margin-top:12px;break-after:avoid;page-break-after:avoid;">*** End Of Report ***</div>';

  const anchorBottomCorner =
    !cfg.hasFullPageLetterhead &&
    (options.letterhead || Boolean(options.compactDigital) || Boolean(signatureHtml));
  const wrapBlockLayout = (tableInner: string, bottomInner: string, pageBreakStyle: string, draftHtml: string) => {
    if (anchorBottomCorner) {
      return `
        <div class="visit-block" style="position:relative;display:flex;flex-direction:column;justify-content:space-between;min-height:${cfg.innerHeightMm}mm;${pageBreakStyle}">
          ${draftHtml}
          <div style="position:relative;z-index:1;">${tableInner}</div>
          <div style="position:relative;z-index:1;margin-top:auto;padding-top:16px;break-inside:avoid;page-break-inside:avoid;">${bottomInner}</div>
        </div>
      `;
    }
    return `
      <div class="visit-block" style="position:relative;${pageBreakStyle}">
        ${draftHtml}
        ${tableInner}
        ${bottomInner}
      </div>
    `;
  };

  const html =
    options.layout === 'separate'
      ? tests
          .map((vt, idx) => {
            const pageBreak = forcePageBreakFirst || idx > 0 ? 'page-break-before: always; break-before: page;' : '';
            const draftHtml = buildDraftOverlayHtml(settings, !vt.approved, showWm);
            const metaBox = renderPatientMetaBox(detail, settings, vt.sampleCollectedAt, vt.completedAt, hideRefererName);
            const pageFooter =
              allowBottomFooter && settings.showPageNumbers !== false
                ? renderFooterBar(`Page ${idx + 1} of ${tests.length}`)
                : footerHtml;
            const tableInner = `
              <table class="rx-visit-table" style="width:100%;border-collapse:collapse;position:relative;z-index:1;">
                <thead class="rx-repeat-head">
                  ${topSpacerRow}
                  <tr><td class="lh-print-cell" style="padding:0 0 6px 0;border:0;">${headerHtml}${metaBox}</td></tr>
                </thead>
                ${bottomSpacerFoot}
                <tbody>
                  <tr><td class="lh-print-cell" style="padding:0;border:0;">
                    ${renderTestGroupTable(vt, cfg, settings, showTestMethod, { showDepartmentHeader: showDeptHeader })}
                    ${idx === tests.length - 1 ? endMarkerHtml : ''}
                  </td></tr>
                </tbody>
              </table>
            `;
            const bottomInner = `${signatureHtml}${pageFooter}`;
            return wrapBlockLayout(tableInner, bottomInner, pageBreak, draftHtml);
          })
          .join('')
      : (() => {
          const tableInner = `
            <table class="rx-visit-table" style="width:100%;border-collapse:collapse;position:relative;z-index:1;">
              <thead class="rx-repeat-head">
                ${topSpacerRow}
                <tr><td class="lh-print-cell" style="padding:0 0 6px 0;border:0;">${headerHtml}${renderPatientMetaBox(detail, settings, tests[0]?.sampleCollectedAt, tests[0]?.completedAt, hideRefererName)}</td></tr>
              </thead>
              ${bottomSpacerFoot}
              ${tests
                .map((vt, idx) => {
                  const startNew = idx > 0 && vt.startOnNewPage ? 'break-before:page;page-break-before:always;' : '';
                  const prev = idx > 0 ? tests[idx - 1] : null;
                  const sharesPageParamTable =
                    idx > 0 &&
                    !vt.startOnNewPage &&
                    vt.reportType !== 'PLAIN_TEXT' &&
                    prev !== null &&
                    prev.reportType !== 'PLAIN_TEXT';
                  const isLast = idx === tests.length - 1;
                  return `<tbody style="${startNew}"><tr><td class="lh-print-cell" style="padding:0;border:0;">${renderTestGroupTable(
                    vt,
                    cfg,
                    settings,
                    showTestMethod,
                    {
                      omitTableHeader: sharesPageParamTable,
                      showDepartmentHeader: showDeptHeader,
                    },
                  )}${isLast ? endMarkerHtml : ''}</td></tr></tbody>`;
                })
                .join('')}
            </table>
          `;
          const bottomInner = `${signatureHtml}${footerHtml}`;
          return wrapBlockLayout(
            tableInner,
            bottomInner,
            forcePageBreakFirst ? 'page-break-before: always; break-before: page;' : '',
            buildDraftOverlayHtml(settings, hasUnapproved, showWm),
          );
        })();

  return { html, hasUnapproved };
}

function buildWatermarksHtml(settings: LabSettings, showWatermark = true): string {
  if (!showWatermark) return '';
  const effectiveMode =
    settings.watermarkMode ?? (settings.watermarkEnabled && settings.watermarkDataUrl ? 'image' : 'off');
  if (effectiveMode === 'off') return '';

  const opacity = safeNum(settings.watermarkOpacity, 0.08, 0.03, 0.3);
  const angle = safeNum(settings.watermarkAngleDeg, -32, -75, 75);

  if (effectiveMode === 'text') {
    const text = (settings.watermarkText ?? '').trim();
    if (!text) return '';
    const fontFamily = sanitizeFontFamily(settings.watermarkFontFamily, 'Arial, Helvetica, sans-serif');
    const fontSize = safeNum(settings.watermarkFontSizePx, 48, 18, 110);
    const fontWeight = settings.watermarkFontWeight === 'normal' ? '400' : '800';
    const color = safeHexColor(settings.watermarkColor, '#64748b');
    return `<div class="rx-watermark" style="position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(${angle}deg);font-family:${fontFamily};font-size:${fontSize}px;font-weight:${fontWeight};color:${color};opacity:${opacity};letter-spacing:2px;pointer-events:none;z-index:0;white-space:nowrap;">${esc(text)}</div>`;
  }

  const watermarkUrl = settings.watermarkDataUrl || settings.logoDataUrl;
  return watermarkUrl
    ? `<img class="rx-watermark" src="${esc(watermarkUrl)}" alt="" style="position:fixed;top:52%;left:50%;transform:translate(-50%,-50%) rotate(${angle}deg);width:280px;opacity:${opacity};pointer-events:none;z-index:0;" />`
    : '';
}

function wrapReportDocument(
  title: string,
  cfg: ResolvedPageConfig,
  watermarksHtml: string,
  bodyHtml: string,
  keepLetterheadBgInPrint = false,
): string {
  const useSpacerRows = cfg.hasFullPageLetterhead && keepLetterheadBgInPrint;
  // Physical print on pre-printed letterhead MUST use native @page margins so Page 2+ (back-to-back,
  // natural overflow, forced page breaks, and batch reports) never print inside pre-printed areas.
  const pageRule = useSpacerRows
    ? `@page { size: ${cfg.paperSize} ${cfg.orientation}; margin: 0; }`
    : `@page { size: ${cfg.paperSize} ${cfg.orientation}; margin: ${cfg.marginTopMm}mm ${cfg.marginRightMm}mm ${cfg.marginBottomMm}mm ${cfg.marginLeftMm}mm; }`;
  const hideBgPrintRule = !keepLetterheadBgInPrint && cfg.hasFullPageLetterhead
    ? ' .rx-lh-ref-bg { display: none !important; }'
    : '';
  const darkPrintCss = `
    html, body, * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @media print {
      html, body { color: #000000 !important; background: #ffffff !important; }
      .rx-meta-box, .rx-meta-box td, .rx-visit-table tbody td, .rx-visit-table thead th, .rx-method-text, .rx-note-text, .rx-remarks-box, .rx-plain-box, .rx-end-marker, .rx-sig-block, .rx-sig-block div, .rx-page-footer:not(.rx-designed-footer), .rx-page-footer:not(.rx-designed-footer) span, .rx-rich-content, .rx-rich-content td, .rx-rich-content th, .rx-rich-content p, .rx-rich-content li { color: #000000 !important; }
      .rx-meta-box td, .rx-visit-table tbody td, .rx-norm-val, .rx-plain-box, .rx-remarks-box, .rx-note-text, .rx-method-text, .rx-rich-content td, .rx-rich-content p, .rx-rich-content li { font-weight: 500; }
      .rx-norm-val { font-weight: 500 !important; color: #000000 !important; }
      .rx-visit-table thead th, .rx-col-head th, .rx-end-marker, strong, b { font-weight: 800 !important; color: #000000 !important; }
      .rx-meta-box { border-color: #000000 !important; border-width: 1.2px !important; }
      .rx-col-head { border-top: 1.5px solid #000000 !important; border-bottom: 1.5px solid #000000 !important; }
      .rx-plain-box { border-color: #000000 !important; }
      .rx-rich-content th, .rx-rich-content td { border-color: #000000 !important; }
    }`;
  const printRules = useSpacerRows
    ? `.lh-print-spacer { display: none; } @media print { .sheet { padding: 0 !important; } .lh-print-spacer { display: table-row !important; } .lh-print-cell { padding: 0 ${cfg.marginRightMm}mm 0 ${cfg.marginLeftMm}mm !important; } }${darkPrintCss}`
    : `@media print { .sheet { padding: 0 !important; } .lh-print-spacer { display: none !important; } .lh-print-cell { padding: 0 !important; }${hideBgPrintRule} }${darkPrintCss}`;
  const fullPageBg = cfg.hasFullPageLetterhead
    ? `<img class="rx-lh-ref-bg" src="${esc(cfg.fullPageImageDataUrl)}" alt="Letterhead Reference" style="position:fixed;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;z-index:0;" />`
    : '';
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    ${pageRule}
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ${cfg.fontFamily}; font-size: ${cfg.fontSizeCss}; line-height: ${cfg.lineHeightCss}; color: #000000; background: #ffffff; }
    .sheet { position: relative; z-index: 1; padding: ${cfg.marginTopMm}mm ${cfg.marginRightMm}mm ${cfg.marginBottomMm}mm ${cfg.marginLeftMm}mm; }
    table.rx-visit-table { page-break-inside: auto; break-inside: auto; }
    .rx-repeat-head { display: table-header-group; }
    .rx-repeat-foot { display: table-footer-group; }
    .rx-rich-content p { margin: 2px 0; }
    .rx-rich-content ul, .rx-rich-content ol { margin: 3px 0; padding-left: 18px; }
    .rx-rich-content table { border-collapse: collapse; width: 100%; margin: 4px 0; }
    .rx-rich-content th, .rx-rich-content td { border: 1px solid #000000; padding: 3px 6px; }
    ${printRules}
  </style>
</head>
<body>
  ${fullPageBg}
  ${watermarksHtml}
  <div class="sheet">${bodyHtml}</div>
</body>
</html>`;
}

export function resolveEffectivePrintSettings(
  settings: LabSettings,
  options: Pick<
    ReportPrintOptions,
    | 'letterhead'
    | 'letterheadMode'
    | 'customLetterheadDataUrl'
    | 'customHeaderHeightMm'
    | 'customFooterHeightMm'
    | 'customLeftMarginMm'
    | 'customRightMarginMm'
  >,
): {
  effectiveSettings: LabSettings;
  effectiveLetterhead: boolean;
  marginOverrides?: { topMarginMm?: number; bottomMarginMm?: number; leftMarginMm?: number; rightMarginMm?: number };
} {
  const mode = options.letterheadMode;
  if (mode === 'partner') {
    return {
      effectiveSettings: {
        ...settings,
        fullPageImageDataUrl: options.customLetterheadDataUrl ?? settings.fullPageImageDataUrl,
        headerHeightMm: options.customHeaderHeightMm ?? settings.headerHeightMm,
        footerHeightMm: options.customFooterHeightMm ?? settings.footerHeightMm,
      },
      effectiveLetterhead: true,
      marginOverrides: {
        topMarginMm: options.customHeaderHeightMm,
        bottomMarginMm: options.customFooterHeightMm,
        leftMarginMm: options.customLeftMarginMm,
        rightMarginMm: options.customRightMarginMm,
      },
    };
  }
  if (mode === 'lab') {
    const resolvedBg =
      options.customLetterheadDataUrl !== undefined
        ? options.customLetterheadDataUrl
        : settings.fullPageImageDataUrl;
    return {
      effectiveSettings: {
        ...settings,
        fullPageImageDataUrl: resolvedBg,
        headerHeightMm: options.customHeaderHeightMm ?? settings.headerHeightMm,
        footerHeightMm: options.customFooterHeightMm ?? settings.footerHeightMm,
      },
      effectiveLetterhead: true,
      marginOverrides: {
        topMarginMm: options.customHeaderHeightMm,
        bottomMarginMm: options.customFooterHeightMm,
        leftMarginMm: options.customLeftMarginMm,
        rightMarginMm: options.customRightMarginMm,
      },
    };
  }
  if (mode === 'partner_blank') {
    return {
      effectiveSettings: {
        ...settings,
        fullPageImageDataUrl: '',
        bannerDataUrl: '',
        headerHeightMm: options.customHeaderHeightMm ?? settings.headerHeightMm,
        footerHeightMm: options.customFooterHeightMm ?? settings.footerHeightMm,
      },
      effectiveLetterhead: false,
    };
  }
  if (mode === 'designed') {
    const inv = parseInvoiceHeader(settings.invoiceHeaderJson);
    const topMm = inv?.pageTopMarginMm ?? 6;
    const bottomMm = inv?.pageBottomMarginMm ?? 6;
    const leftMm = inv?.pageLeftMarginMm ?? 8;
    const rightMm = inv?.pageRightMarginMm ?? 8;
    return {
      effectiveSettings: {
        ...settings,
        fullPageImageDataUrl: '',
        bannerDataUrl: '',
        marginTopMm: topMm,
        marginBottomMm: bottomMm,
        marginLeftMm: leftMm,
        marginRightMm: rightMm,
      },
      effectiveLetterhead: true,
      marginOverrides: {
        topMarginMm: topMm,
        bottomMarginMm: bottomMm,
        leftMarginMm: leftMm,
        rightMarginMm: rightMm,
      },
    };
  }
  if (mode === 'plain') {
    return { effectiveSettings: settings, effectiveLetterhead: false };
  }
  return { effectiveSettings: settings, effectiveLetterhead: options.letterhead };
}

export function buildReportPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  options: ReportPrintOptions,
): string {
  const { effectiveSettings, effectiveLetterhead, marginOverrides } = resolveEffectivePrintSettings(settings, options);
  const resolvedOpts: ReportPrintOptions = { ...options, letterhead: effectiveLetterhead };
  const cfg = resolvePageConfig(
    effectiveSettings,
    effectiveLetterhead,
    Boolean(options.compactDigital),
    marginOverrides,
  );
  const keepBg = Boolean(options.keepLetterheadBgInPrint);
  const { html } = renderReportSections(detail, effectiveSettings, resolvedOpts, cfg, false, keepBg);
  const watermarksHtml = buildWatermarksHtml(effectiveSettings, options.showWatermark !== false);
  return wrapReportDocument(
    `${detail.patientSnapshot.fullName} - Lab Report`,
    cfg,
    watermarksHtml,
    html,
    keepBg,
  );
}

/**
 * Renders the digital QR-scan PDF report matching the exact Print Preview choice.
 * For uploaded reference letterheads (`lab` / `partner`), embeds the letterhead image
 * visibly on the phone screen (never stripping to typed fallback text!).
 */
export function buildQrPortalReportHtml(
  detail: VisitDetail,
  settings: LabSettings,
  previewOverrides?: Partial<ReportPrintOptions>,
): string {
  const qrWmOn =
    previewOverrides?.showWatermark !== undefined
      ? Boolean(previewOverrides.showWatermark)
      : Boolean(settings.qrShowWatermark);
  const effectiveSettings: LabSettings = {
    ...settings,
    showQrCode: settings.qrShowPatientQr !== false,
    showBarcode: settings.qrShowBarcode !== false,
    showCollectedReportedTimes: settings.qrShowTimes !== false,
    showTestMethod:
      settings.qrShowTestMethod !== undefined ? Boolean(settings.qrShowTestMethod) : settings.showTestMethod,
    watermarkEnabled: qrWmOn,
    watermarkMode: qrWmOn
      ? settings.watermarkMode && settings.watermarkMode !== 'off'
        ? settings.watermarkMode
        : (settings.watermarkText ?? '').trim() || !settings.watermarkDataUrl
          ? 'text'
          : 'image'
      : 'off',
    watermarkText: (settings.watermarkText ?? '').trim() || settings.labName,
  };

  const hasExplicitSig = previewOverrides?.showSignature !== undefined;
  const showDoc = hasExplicitSig ? Boolean(previewOverrides?.showSignature) : settings.qrShowSignature !== false;
  const showTech = hasExplicitSig ? Boolean(previewOverrides?.showSignature) : settings.qrShowTechSignature !== false;
  const overrideMode = previewOverrides?.letterheadMode;
  const bgCandidate =
    previewOverrides?.customLetterheadDataUrl !== undefined
      ? previewOverrides.customLetterheadDataUrl
      : settings.fullPageImageDataUrl;
  const hasRefLetterheadImg =
    (overrideMode === 'lab' || overrideMode === 'partner') && Boolean((bgCandidate ?? '').trim());

  const resolvedLetterhead =
    overrideMode === 'designed' || hasRefLetterheadImg
      ? true
      : previewOverrides?.letterhead !== undefined
        ? previewOverrides.letterhead
        : settings.qrIncludeHeader !== false;

  return buildReportPrintHtml(detail, effectiveSettings, {
    letterhead: resolvedLetterhead,
    letterheadMode: overrideMode,
    customLetterheadDataUrl: previewOverrides?.customLetterheadDataUrl,
    customHeaderHeightMm: previewOverrides?.customHeaderHeightMm,
    customFooterHeightMm: previewOverrides?.customFooterHeightMm,
    customLeftMarginMm: previewOverrides?.customLeftMarginMm,
    customRightMarginMm: previewOverrides?.customRightMarginMm,
    keepLetterheadBgInPrint: hasRefLetterheadImg,
    compactDigital: !hasRefLetterheadImg && overrideMode !== 'designed',
    showSignature: hasRefLetterheadImg ? false : showDoc || showTech,
    showDoctorSignature: hasRefLetterheadImg ? false : showDoc,
    showTechSignature: hasRefLetterheadImg ? false : showTech,
    allowManualPlainSignature: Boolean(previewOverrides?.allowManualPlainSignature),
    showWatermark: qrWmOn,
    hideFooter: previewOverrides?.hideFooter !== undefined ? previewOverrides.hideFooter : settings.qrShowFooter === false,
    layout: previewOverrides?.layout ?? detail.printMode,
    includePending: previewOverrides?.includePending !== undefined ? previewOverrides.includePending : true,
    singleTestId: previewOverrides?.singleTestId,
    showDepartmentHeader: previewOverrides?.showDepartmentHeader,
    hideRefererName: previewOverrides?.hideRefererName,
  });
}

export function buildBatchReportPrintHtml(
  details: VisitDetail[],
  settings: LabSettings,
  options: ReportPrintOptions,
): string {
  const { effectiveSettings, effectiveLetterhead, marginOverrides } = resolveEffectivePrintSettings(settings, options);
  const resolvedOpts: ReportPrintOptions = { ...options, letterhead: effectiveLetterhead };
  const cfg = resolvePageConfig(
    effectiveSettings,
    effectiveLetterhead,
    Boolean(options.compactDigital),
    marginOverrides,
  );
  const keepBg = Boolean(options.keepLetterheadBgInPrint);
  let renderedAny = false;
  const combined = details
    .map((detail) => {
      const effectiveOptions = options.perVisitLayout ? { ...resolvedOpts, layout: detail.printMode } : resolvedOpts;
      const section = renderReportSections(detail, effectiveSettings, effectiveOptions, cfg, renderedAny, keepBg).html;
      if (section) renderedAny = true;
      return section;
    })
    .join('');
  const watermarksHtml = buildWatermarksHtml(effectiveSettings, options.showWatermark !== false);
  return wrapReportDocument(
    `Batch Reports (${details.length})`,
    cfg,
    watermarksHtml,
    combined,
    keepBg,
  );
}
