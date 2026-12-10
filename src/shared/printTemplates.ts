import { formatAbnormalDisplay } from './calculations';
import { renderCode128Svg, renderQrSvg } from './codes';
import type {
  InvoiceHeaderConfig,
  LabSettings,
  PageSetupSignatory,
  QcControl,
  QcEntry,
  ReceiptFormat,
  ReportPrintOptions,
  RowDensity,
  VisitDetail,
  VisitTestDetail,
} from './types';

function esc(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatMoney(n: number): string {
  return `₹${(Number(n) || 0).toFixed(2)}`;
}

interface ResolvedPageConfig {
  paperSize: 'A4' | 'A5' | 'Letter';
  orientation: 'portrait' | 'landscape';
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  accentColor: string;
  fontFamily: string;
  fontSizePt: number;
  fontSizeCss: string;
  lineHeightCss: string;
  rowPadY: string;
  hasFullPageLetterhead: boolean;
  fullPageImageDataUrl: string;
}

function parseSignatories(raw?: string): PageSetupSignatory[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, 3)
      .map((item) => ({
        signatureImageDataUrl: String(item?.signatureImageDataUrl ?? ''),
        title: String(item?.title ?? ''),
        subTitle: String(item?.subTitle ?? ''),
      }))
      .filter((s) => Boolean(s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim()));
  } catch {
    return [];
  }
}

function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

function safeHexColor(val: unknown, fallback = '#0f172a'): string {
  const s = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

function parseInvoiceHeader(raw?: string): InvoiceHeaderConfig | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const logoImageDataUrl = String(parsed.logoImageDataUrl ?? parsed.logoDataUrl ?? '');
    const logoSide = parsed.logoSide === 'right' ? 'right' : 'left';
    const rawHeightCm = parsed.headerHeightCm ?? (Number.isFinite(Number(parsed.headerHeightPx)) ? Number(parsed.headerHeightPx) / 37.8 : 2.5);
    const rawPadMm = parsed.headerPaddingMm ?? (Number.isFinite(Number(parsed.innerMarginPx)) ? Number(parsed.innerMarginPx) / 3.78 : 3);
    const headerHeightCm = safeNum(rawHeightCm, 2.5, 0.5, 10);
    const headerPaddingMm = safeNum(rawPadMm, 3, 0, 30);
    const headerTexts = Array.isArray(parsed.headerTexts)
      ? parsed.headerTexts.map((line: Record<string, unknown>) => ({
          text: String(line?.text ?? ''),
          fontSizePx: safeNum(line?.fontSizePx, 12, 8, 36),
          bold: Boolean(line?.bold),
          italic: Boolean(line?.italic),
          underline: Boolean(line?.underline),
          align: (line?.align === 'center' || line?.align === 'right' ? line.align : 'left') as 'left' | 'center' | 'right',
          color: safeHexColor(line?.color, '#0f172a'),
        }))
      : [];
    if (!logoImageDataUrl && !headerTexts.some((l: { text: string }) => l.text.trim())) {
      return null;
    }
    return {
      logoImageDataUrl,
      logoSide,
      headerHeightCm,
      headerPaddingMm,
      headerTexts,
    };
  } catch {
    return null;
  }
}

function resolvePageConfig(settings: LabSettings, letterhead: boolean): ResolvedPageConfig {
  const density: RowDensity = settings.rowDensity ?? 'normal';
  const rowPadY = density === 'compact' ? '2px' : density === 'spacious' ? '6px' : '3.5px';
  const rawColor = (settings.accentColor ?? '').trim();
  const accentColor = /^#[0-9a-fA-F]{3,8}$/.test(rawColor) ? rawColor : '#1e4fc2';
  const fontSizePt = Math.min(14, Math.max(8, Number(settings.fontSizePt) || 11));
  const usePx = settings.fontSizePx !== undefined && Number(settings.fontSizePx) > 0;
  const clampedPx = usePx ? Math.min(14, Math.max(8, Number(settings.fontSizePx))) : 0;
  const fontSizeCss = usePx ? `${clampedPx}px` : `${fontSizePt}pt`;
  const lineHeightCss =
    settings.lineSpacing !== undefined && Number(settings.lineSpacing) > 0
      ? String(Math.min(2, Math.max(0.8, Number(settings.lineSpacing))))
      : '1.35';
  const chosenFont = (settings.fontFamily ?? 'Arial').trim().replace(/['";<>]/g, '');
  const resolvedFont = !chosenFont
    ? 'Arial, Helvetica, sans-serif'
    : chosenFont.includes(',')
      ? chosenFont
      : `'${chosenFont}', Arial, Helvetica, sans-serif`;

  const useUnifiedMargins = settings.headerHeightMm !== undefined;
  const marginTopMm = useUnifiedMargins
    ? Math.max(0, Number(settings.headerHeightMm) || 0)
    : letterhead
      ? (settings.marginTopMm ?? 10)
      : (settings.letterheadTopMarginMm ?? 36);
  const marginBottomMm = useUnifiedMargins
    ? Math.max(0, Number(settings.footerHeightMm) || 0)
    : letterhead
      ? (settings.marginBottomMm ?? 12)
      : (settings.letterheadBottomMarginMm ?? 22);
  const sidePad = Math.max(0, Number(settings.sidePaddingMm) || 0);
  const marginLeftMm = useUnifiedMargins
    ? sidePad
    : letterhead
      ? (settings.marginLeftMm ?? 12)
      : (settings.letterheadLeftMarginMm ?? 12);
  const marginRightMm = useUnifiedMargins
    ? sidePad
    : letterhead
      ? (settings.marginRightMm ?? 12)
      : (settings.letterheadRightMarginMm ?? 12);
  const fullPageImageDataUrl = (settings.fullPageImageDataUrl ?? '').trim();

  return {
    paperSize: settings.paperSize ?? 'A4',
    orientation: settings.orientation ?? 'portrait',
    marginTopMm,
    marginRightMm,
    marginBottomMm,
    marginLeftMm,
    accentColor,
    fontFamily: resolvedFont,
    fontSizePt,
    fontSizeCss,
    lineHeightCss,
    rowPadY,
    hasFullPageLetterhead: Boolean(letterhead && fullPageImageDataUrl),
    fullPageImageDataUrl,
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

  if (style === 'custom_banner' && settings.bannerDataUrl) {
    return `
      <div style="margin-bottom:10px;border-bottom:2px solid ${accentColor};padding-bottom:6px;">
        <img src="${esc(settings.bannerDataUrl)}" alt="${esc(settings.labName)}" style="width:100%;max-height:110px;object-fit:contain;display:block;" />
        ${settings.nablNumber ? `<div style="text-align:right;font-size:10px;font-weight:700;color:${accentColor};margin-top:3px;">NABL / Reg No: ${esc(settings.nablNumber)}</div>` : ''}
      </div>
    `;
  }

  if (style === 'centered') {
    const contacts = [settings.address, settings.phones ? `Ph: ${settings.phones}` : '', settings.email]
      .filter(Boolean)
      .map((c) => esc(c))
      .join(' • ');
    return `
      <div style="text-align:center;padding-bottom:10px;border-bottom:2.5px solid ${accentColor};margin-bottom:10px;">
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
      <div style="display:flex;justify-content:space-between;align-items:flex-end;padding-bottom:8px;border-bottom:1.5px solid ${accentColor};margin-bottom:10px;">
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
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:2.5px solid ${accentColor};margin-bottom:10px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${logoHtml}
        <div>
          <div style="font-size:22px;font-weight:800;color:${accentColor};letter-spacing:-0.3px;line-height:1.1;">${esc(settings.labName)}</div>
          ${settings.tagline ? `<div style="font-size:10px;font-weight:600;color:#475569;margin-top:3px;letter-spacing:0.6px;text-transform:uppercase;">${esc(settings.tagline)}</div>` : ''}
          ${nablLine}
        </div>
      </div>
      <div style="text-align:right;font-size:11px;color:#334155;line-height:1.45;max-width:250px;">
        ${settings.address ? `<div><strong>Addr:</strong> ${esc(settings.address)}</div>` : ''}
        ${settings.phones ? `<div><strong>Ph:</strong> ${esc(settings.phones)}</div>` : ''}
        ${settings.email ? `<div><strong>Email:</strong> ${esc(settings.email)}</div>` : ''}
        ${settings.website ? `<div><strong>Web:</strong> ${esc(settings.website)}</div>` : ''}
      </div>
    </div>
  `;
}

function renderPatientMetaBox(
  detail: VisitDetail,
  settings: LabSettings,
  firstCollectedAt?: string | null,
  firstReportedAt?: string | null,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const showQr = settings.showQrCode !== false;
  const showBarcode = settings.showBarcode !== false;
  const showTimes = settings.showCollectedReportedTimes !== false;
  const qrSvg = showQr ? renderQrSvg(`REPORT-X|UID:${p.uid}|INV:${detail.invoiceNo}`, 62) : '';
  const barcodeSvg = showBarcode ? renderCode128Svg(p.uid, { height: 34, showText: false, barWidth: 1.15 }) : '';

  return `
    <div style="border:1px solid #94a3b8;border-radius:4px;padding:8px 10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;background:#ffffff;">
      <table style="font-size:inherit;border-collapse:collapse;width:44%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:88px;">Name</td><td>: <strong>${esc(fullName)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Age/Gender</td><td>: ${esc(p.age)} ${esc(p.ageUnit)} / ${esc(p.gender)}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Refer By</td><td>: ${esc(detail.refererName || 'SELF')}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Mobile</td><td>: ${esc(p.mobile || '-')}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Doctor Name</td><td>: ${esc(detail.doctorName || '-')}</td></tr>
      </table>
      ${showQr ? `<div style="display:flex;align-items:center;gap:6px;"><div>${qrSvg}</div></div>` : ''}
      <table style="font-size:inherit;border-collapse:collapse;width:36%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:86px;">Patient UID</td><td>: <strong>${esc(p.uid)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Booked on</td><td>: ${esc(formatDateTime(detail.visitDate))}</td></tr>
        ${showTimes ? `<tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Collected on</td><td>: ${esc(formatDateTime(firstCollectedAt ?? detail.visitDate))}</td></tr>` : ''}
        ${showTimes ? `<tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Reported on</td><td>: ${esc(formatDateTime(firstReportedAt ?? new Date().toISOString()))}</td></tr>` : ''}
      </table>
      ${
        showBarcode
          ? `<div style="min-height:115px;width:42px;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><div style="transform:rotate(-90deg);transform-origin:center;">${barcodeSvg}</div></div>`
          : ''
      }
    </div>
  `;
}

function renderTestGroupTable(
  vt: VisitTestDetail,
  cfg: ResolvedPageConfig,
  settings: LabSettings,
  showTestMethod: boolean,
): string {
  let lastHeading = '';
  const rowsHtml = vt.results
    .map((r) => {
      let headingRow = '';
      if (r.sectionHeading && r.sectionHeading !== lastHeading) {
        lastHeading = r.sectionHeading;
        headingRow = `<tr><td colspan="4" style="padding:7px 4px 3px 4px;font-weight:700;font-size:${cfg.fontSizeCss};text-decoration:underline;color:#0f172a;">${esc(r.sectionHeading)}</td></tr>`;
      }
      const abn = formatAbnormalDisplay(
        r.flag,
        settings.abnormalValueStyle,
        settings.abnormalSymbolStyle,
        settings.abnormalColorScheme,
      );
      const flagBadge = abn.symbol
        ? ` <span style="color:${abn.color};font-size:0.88em;font-weight:700;">${esc(abn.symbol)}</span>`
        : '';
      const noteHtml = r.note ? `<div style="font-size:0.86em;color:#64748b;margin-top:1px;">Note: ${esc(r.note)}</div>` : '';
      return `
        ${headingRow}
        <tr>
          <td style="padding:${cfg.rowPadY} 6px;color:#0f172a;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.parameterName)}${noteHtml}</td>
          <td style="padding:${cfg.rowPadY} 6px;vertical-align:top;line-height:${cfg.lineHeightCss};"><span style="font-weight:${abn.fontWeight};color:${abn.color};text-decoration:${abn.textDecoration};">${esc(r.value || '-')}</span>${flagBadge}</td>
          <td style="padding:${cfg.rowPadY} 6px;color:#334155;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.unit)}</td>
          <td style="padding:${cfg.rowPadY} 6px;color:#334155;vertical-align:top;line-height:${cfg.lineHeightCss};">${esc(r.refDisplay)}</td>
        </tr>
      `;
    })
    .join('');

  const methodHtml =
    showTestMethod && vt.defaultMethod
      ? `<div style="font-size:0.85em;font-weight:400;color:#475569;text-align:center;margin-bottom:3px;">Method: ${esc(vt.defaultMethod)}</div>`
      : '';

  const remarksHtml = vt.remarks
    ? `<div style="margin-top:8px;padding:6px 8px;background:#f8fafc;border-left:3px solid ${cfg.accentColor};font-size:0.95em;color:#1e293b;"><strong>Remarks / Impression:</strong> ${esc(vt.remarks)}</div>`
    : '';

  return `
    <div style="margin-bottom:14px;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#cbd5e1;color:#0f172a;">
            <th style="text-align:left;padding:5px 6px;width:40%;">Test Name</th>
            <th style="text-align:left;padding:5px 6px;width:20%;">Observed Value</th>
            <th style="text-align:left;padding:5px 6px;width:15%;">Unit</th>
            <th style="text-align:left;padding:5px 6px;width:25%;">Reference Range</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colspan="4" style="text-align:center;padding:7px 4px 2px 4px;font-size:calc(${cfg.fontSizeCss} + 2px);font-weight:800;text-decoration:underline;color:#0f172a;">${esc(vt.groupName)}${methodHtml}</td>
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
    ? `<div style="border-top:1px solid #64748b;padding-top:3px;font-size:11px;font-weight:700;color:#0f172a;">${esc(name)}</div>
       ${qualification ? `<div style="font-size:9.5px;color:#475569;">${esc(qualification)}</div>` : ''}`
    : '';

  if (!sigImg && !textBlock) return '';

  return `
    <div style="text-align:center;min-width:150px;">
      ${sigImg}
      ${textBlock}
    </div>
  `;
}

function renderSignatureBlock(settings: LabSettings, letterhead: boolean): string {
  const showImage = letterhead ? settings.signatureOnLetterhead !== false : settings.signatureOnPlain !== false;
  const showNameTitle = letterhead ? settings.doctorNameOnLetterhead !== false : settings.doctorNameOnPlain !== false;
  if (!showImage && !showNameTitle) return '';

  const signatories = parseSignatories(settings.signatoriesJson);
  if (signatories.length > 0) {
    const cells = signatories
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
      <div style="display:flex;justify-content:${cells.length === 1 ? 'flex-end' : 'space-between'};align-items:flex-end;gap:16px;margin-top:22px;padding-top:8px;">
        ${cells.join('')}
      </div>
    `;
  }

  const primary = renderSingleSignature(
    settings.doctorName || 'Authorized Signatory',
    settings.doctorQualification || '',
    settings.signatureDataUrl || '',
    showImage,
    showNameTitle,
  );

  if (settings.dualSignatureEnabled) {
    const secondary = renderSingleSignature(
      settings.techName || 'Lab Technician',
      settings.techQualification || '',
      settings.techSignatureDataUrl || '',
      showImage,
      showNameTitle,
    );
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:22px;padding-top:8px;">
        ${secondary}
        ${primary}
      </div>
    `;
  }

  return `
    <div style="display:flex;justify-content:flex-end;margin-top:22px;padding-top:8px;">
      ${primary}
    </div>
  `;
}

export function resolvePrintableTests(
  detail: VisitDetail,
  options: Pick<ReportPrintOptions, 'singleTestId' | 'includePending'>,
): VisitTestDetail[] {
  let tests = detail.visitTests;
  if (options.singleTestId) {
    return tests.filter((t) => t.id === options.singleTestId);
  }
  if (!options.includePending) {
    const completed = tests.filter((t) => t.status === 'completed');
    tests = completed.length > 0 ? completed : tests;
  }
  return tests;
}

function buildDraftOverlayHtml(settings: LabSettings, active: boolean): string {
  if (!active || settings.showDraftWatermark === false) return '';
  const opacity = Math.min(0.3, Math.max(0.03, Number(settings.watermarkOpacity) || 0.08));
  return `<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-32deg);font-size:52px;font-weight:900;letter-spacing:4px;color:#dc2626;opacity:${opacity};pointer-events:none;z-index:0;white-space:nowrap;">DRAFT / UNAPPROVED</div>`;
}

function renderReportSections(
  detail: VisitDetail,
  settings: LabSettings,
  options: ReportPrintOptions,
  cfg: ResolvedPageConfig,
  forcePageBreakFirst = false,
): { html: string; hasUnapproved: boolean } {
  const tests = resolvePrintableTests(detail, options);
  const hasUnapproved = tests.some((t) => !t.approved);
  const showTestMethod = settings.showTestMethod !== false;
  const headerHtml =
    options.letterhead && !cfg.hasFullPageLetterhead ? renderLetterheadHeader(settings, cfg.accentColor) : '';
  const signatureHtml = options.showSignature ? renderSignatureBlock(settings, options.letterhead) : '';

  const footerText = (settings.footerText ?? '').trim() || `${settings.labName} — End of Report`;
  const footerHtml =
    options.letterhead && !cfg.hasFullPageLetterhead
      ? `<div style="margin-top:14px;border-top:1px solid #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;gap:8px;font-size:9.5px;color:#64748b;">
         <span>Invoice: ${esc(detail.invoiceNo)} • UID: ${esc(detail.patientSnapshot.uid)}</span>
         <span>${esc(footerText)}</span>
         ${settings.showPageNumbers !== false ? `<span>${options.layout === 'separate' ? 'Page 1 of 1' : 'Report'}</span>` : ''}
       </div>`
      : '';

  const html =
    options.layout === 'separate'
      ? tests
          .map((vt, idx) => {
            const pageBreak = forcePageBreakFirst || idx > 0 ? 'page-break-before: always;' : '';
            const draftHtml = buildDraftOverlayHtml(settings, !vt.approved);
            const pageFooter =
              options.letterhead && !cfg.hasFullPageLetterhead && settings.showPageNumbers !== false
                ? `<div style="margin-top:14px;border-top:1px solid #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;gap:8px;font-size:9.5px;color:#64748b;">
                     <span>Invoice: ${esc(detail.invoiceNo)} • UID: ${esc(detail.patientSnapshot.uid)}</span>
                     <span>${esc(footerText)}</span>
                     <span>Page ${idx + 1} of ${tests.length}</span>
                   </div>`
                : footerHtml;
            return `
              <div class="visit-block" style="position:relative;overflow:hidden;${pageBreak}">
                ${draftHtml}
                <div style="position:relative;z-index:1;">
                  ${headerHtml}
                  ${renderPatientMetaBox(detail, settings, vt.sampleCollectedAt, vt.completedAt)}
                  ${renderTestGroupTable(vt, cfg, settings, showTestMethod)}
                  ${signatureHtml}
                  ${pageFooter}
                </div>
              </div>
            `;
          })
          .join('')
      : `
        <div class="visit-block" style="position:relative;overflow:hidden;${forcePageBreakFirst ? 'page-break-before: always;' : ''}">
          ${buildDraftOverlayHtml(settings, hasUnapproved)}
          <div style="position:relative;z-index:1;">
            ${headerHtml}
            ${renderPatientMetaBox(detail, settings, tests[0]?.sampleCollectedAt, tests[0]?.completedAt)}
            ${tests.map((vt) => renderTestGroupTable(vt, cfg, settings, showTestMethod)).join('')}
            ${signatureHtml}
            ${footerHtml}
          </div>
        </div>
      `;

  return { html, hasUnapproved };
}

function buildWatermarksHtml(settings: LabSettings, letterhead: boolean): string {
  const opacity = Math.min(0.3, Math.max(0.03, Number(settings.watermarkOpacity) || 0.08));
  const watermarkUrl = settings.watermarkEnabled ? settings.watermarkDataUrl || settings.logoDataUrl : '';
  return letterhead && watermarkUrl
    ? `<img src="${esc(watermarkUrl)}" alt="" style="position:fixed;top:52%;left:50%;transform:translate(-50%,-50%);width:280px;opacity:${opacity};pointer-events:none;z-index:0;" />`
    : '';
}

function wrapReportDocument(title: string, cfg: ResolvedPageConfig, watermarksHtml: string, bodyHtml: string): string {
  const pageRule = cfg.hasFullPageLetterhead
    ? `@page { size: ${cfg.paperSize} ${cfg.orientation}; margin: 0; }`
    : `@page { size: ${cfg.paperSize} ${cfg.orientation}; margin: ${cfg.marginTopMm}mm ${cfg.marginRightMm}mm ${cfg.marginBottomMm}mm ${cfg.marginLeftMm}mm; }`;
  const printRules = cfg.hasFullPageLetterhead
    ? `.lh-print-spacer { display: none; } @media print { .sheet { padding: 0 !important; } .lh-print-spacer { display: table-row !important; } .lh-print-cell { padding: 0 ${cfg.marginRightMm}mm 0 ${cfg.marginLeftMm}mm !important; } }`
    : '@media print { .sheet { padding: 0 !important; } }';
  const fullPageBg = cfg.hasFullPageLetterhead
    ? `<img src="${esc(cfg.fullPageImageDataUrl)}" alt="Letterhead" style="position:fixed;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;z-index:0;" />`
    : '';
  const innerSheet = cfg.hasFullPageLetterhead
    ? `<table style="width:100%;border-collapse:collapse;">
        <thead><tr class="lh-print-spacer"><td style="height: ${cfg.marginTopMm}mm;padding:0;border:0;"></td></tr></thead>
        <tfoot><tr class="lh-print-spacer"><td style="height: ${cfg.marginBottomMm}mm;padding:0;border:0;"></td></tr></tfoot>
        <tbody><tr><td class="lh-print-cell" style="padding:0;border:0;">${bodyHtml}</td></tr></tbody>
      </table>`
    : bodyHtml;
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    ${pageRule}
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ${cfg.fontFamily}; font-size: ${cfg.fontSizeCss}; line-height: ${cfg.lineHeightCss}; color: #0f172a; background: #ffffff; }
    .sheet { position: relative; z-index: 1; padding: ${cfg.marginTopMm}mm ${cfg.marginRightMm}mm ${cfg.marginBottomMm}mm ${cfg.marginLeftMm}mm; }
    ${printRules}
  </style>
</head>
<body>
  ${fullPageBg}
  ${watermarksHtml}
  <div class="sheet">${innerSheet}</div>
</body>
</html>`;
}

export function buildReportPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  options: ReportPrintOptions,
): string {
  const cfg = resolvePageConfig(settings, options.letterhead);
  const { html } = renderReportSections(detail, settings, options, cfg, false);
  const watermarksHtml = buildWatermarksHtml(settings, options.letterhead);
  return wrapReportDocument(`${detail.patientSnapshot.fullName} - Lab Report`, cfg, watermarksHtml, html);
}

export function buildBatchReportPrintHtml(
  details: VisitDetail[],
  settings: LabSettings,
  options: ReportPrintOptions,
): string {
  const cfg = resolvePageConfig(settings, options.letterhead);
  const combined = details
    .map((detail, idx) => {
      const effectiveOptions = options.perVisitLayout ? { ...options, layout: detail.printMode } : options;
      return renderReportSections(detail, settings, effectiveOptions, cfg, idx > 0).html;
    })
    .join('');
  const watermarksHtml = buildWatermarksHtml(settings, options.letterhead);
  return wrapReportDocument(`Batch Reports (${details.length})`, cfg, watermarksHtml, combined);
}

export function buildReceiptPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  format: ReceiptFormat,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const isThermal = format === '80mm' || format === '58mm';
  const is58mm = format === '58mm';
  const pageCss =
    format === '80mm'
      ? '@page { size: 80mm auto; margin: 3mm; } body { width: 74mm; font-size: 11px; }'
      : format === '58mm'
        ? '@page { size: 58mm auto; margin: 2mm; } body { width: 54mm; font-size: 9.5px; }'
        : format === 'a5'
          ? '@page { size: A5; margin: 10mm; } body { font-size: 12px; }'
          : '@page { size: A4; margin: 12mm; } body { font-size: 12.5px; }';

  const itemDiscounts = detail.billingItems.reduce((sum, item) => sum + (Number(item.itemDiscount) || 0), 0);

  const itemsRows = detail.billingItems
    .map((item, i) =>
      is58mm
        ? `
      <tr>
        <td style="padding:3px 2px;border-bottom:1px dashed #cbd5e1;">${esc(item.name)}</td>
        <td style="padding:3px 2px;border-bottom:1px dashed #cbd5e1;text-align:right;font-weight:600;">${formatMoney(item.netAmount)}</td>
      </tr>`
        : `
      <tr>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;">${isThermal ? '' : `${i + 1}. `}${esc(item.name)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;">${formatMoney(item.unitPrice)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;">${item.itemDiscount > 0 ? formatMoney(item.itemDiscount) : '-'}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;font-weight:600;">${formatMoney(item.netAmount)}</td>
      </tr>`,
    )
    .join('');

  const paymentsRows = detail.payments
    .map(
      (pay) => `
      <div style="display:flex;justify-content:space-between;font-size:0.9em;color:#475569;">
        <span>${pay.isRefund ? 'Refund' : 'Paid'} (${esc(pay.mode)})</span>
        <span>${pay.isRefund ? '-' : ''}${formatMoney(pay.amount)}</span>
      </div>`,
    )
    .join('');

  const overpaid = Math.max(0, Math.round((detail.paidAmount - detail.total) * 100) / 100);

  const invoiceHeaderCfg = !isThermal ? parseInvoiceHeader(settings.invoiceHeaderJson) : null;
  const headerSectionHtml = invoiceHeaderCfg
    ? `
      <div style="border-bottom:1.5px solid #0f172a;padding:${invoiceHeaderCfg.headerPaddingMm}mm;margin-bottom:8px;min-height:${invoiceHeaderCfg.headerHeightCm}cm;display:flex;flex-direction:${invoiceHeaderCfg.logoSide === 'right' ? 'row-reverse' : 'row'};align-items:center;justify-content:space-between;gap:10px;">
        ${
          invoiceHeaderCfg.logoImageDataUrl
            ? `<img src="${esc(invoiceHeaderCfg.logoImageDataUrl)}" alt="Logo" style="max-height:64px;max-width:120px;object-fit:contain;" />`
            : ''
        }
        <div style="flex:1;">
          ${invoiceHeaderCfg.headerTexts
            .map(
              (line) =>
                `<div style="font-size:${line.fontSizePx}px;font-weight:${line.bold ? 700 : 400};font-style:${line.italic ? 'italic' : 'normal'};text-decoration:${line.underline ? 'underline' : 'none'};text-align:${line.align};color:${esc(line.color)};line-height:1.35;">${esc(line.text)}</div>`,
            )
            .join('')}
          <div style="margin-top:4px;font-weight:700;letter-spacing:0.6px;font-size:0.9em;text-align:center;">CASH RECEIPT / BILL (${format.toUpperCase()})</div>
        </div>
      </div>
    `
    : `
      <div style="text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:6px;margin-bottom:8px;">
        <div style="font-size:1.25em;font-weight:800;">${esc(settings.labName)}</div>
        ${settings.address ? `<div style="font-size:0.85em;color:#475569;">${esc(settings.address)}</div>` : ''}
        ${settings.phones ? `<div style="font-size:0.85em;color:#475569;">Ph: ${esc(settings.phones)}</div>` : ''}
        <div style="margin-top:4px;font-weight:700;letter-spacing:0.6px;font-size:0.95em;">CASH RECEIPT / BILL (${format.toUpperCase()})</div>
      </div>
    `;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${esc(detail.invoiceNo)} (${format.toUpperCase()})</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; }
    body { margin: 0 auto; font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #fff; }
  </style>
</head>
<body>
  ${headerSectionHtml}

  <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-bottom:8px;font-size:0.92em;">
    <div>
      <div><strong>Bill No:</strong> ${esc(detail.invoiceNo)}</div>
      <div><strong>UID:</strong> ${esc(p.uid)}</div>
      <div><strong>Patient:</strong> ${esc(fullName)} (${esc(p.age)}${esc(p.ageUnit[0])}/${esc(p.gender[0])})</div>
    </div>
    <div style="text-align:${isThermal ? 'left' : 'right'};">
      <div><strong>Date:</strong> ${esc(formatDateTime(detail.visitDate))}</div>
      <div><strong>Ref By:</strong> ${esc(detail.refererName || 'SELF')}</div>
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
    <thead>
      ${
        is58mm
          ? `<tr style="border-top:1px solid #0f172a;border-bottom:1px solid #0f172a;background:#f8fafc;">
              <th style="text-align:left;padding:3px 2px;">Test / Package</th>
              <th style="text-align:right;padding:3px 2px;">Net</th>
            </tr>`
          : `<tr style="border-top:1px solid #0f172a;border-bottom:1px solid #0f172a;background:#f8fafc;">
              <th style="text-align:left;padding:4px 3px;">Test / Package</th>
              <th style="text-align:right;padding:4px 3px;">MRP</th>
              <th style="text-align:right;padding:4px 3px;">Disc</th>
              <th style="text-align:right;padding:4px 3px;">Net</th>
            </tr>`
      }
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>

  <div style="border-top:1px solid #0f172a;padding-top:6px;display:flex;flex-direction:column;gap:3px;">
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${formatMoney(detail.subtotal)}</span></div>
    ${itemDiscounts > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Item Discounts</span><span>-${formatMoney(itemDiscounts)}</span></div>` : ''}
    ${detail.discount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Extra Discount</span><span>-${formatMoney(detail.discount)}</span></div>` : ''}
    <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.1em;"><span>Net Payable</span><span>${formatMoney(detail.total)}</span></div>
    ${paymentsRows}
    <div style="display:flex;justify-content:space-between;font-weight:700;color:${overpaid > 0 ? '#d97706' : detail.balance > 0 ? '#dc2626' : '#16a34a'};border-top:1px dashed #cbd5e1;padding-top:4px;">
      <span>${overpaid > 0 ? 'Refund Due to Patient' : 'Balance Due'}</span><span>${formatMoney(overpaid > 0 ? overpaid : detail.balance)}</span>
    </div>
  </div>

  <div style="text-align:center;margin-top:10px;">
    ${renderCode128Svg(detail.invoiceNo, { height: 24, showText: false, barWidth: 1.0 })}
    <div style="font-size:0.8em;color:#64748b;margin-top:4px;">Thank you! Wishing you good health.</div>
  </div>
</body>
</html>`;
}

export function buildSampleStickerHtml(
  detail: VisitDetail,
  sampleTests: VisitTestDetail[],
  settings: LabSettings,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const w = settings.barcodeWidthMm || 50;
  const h = settings.barcodeHeightMm || 25;

  const groupedBySample = new Map<string, VisitTestDetail[]>();
  for (const t of sampleTests) {
    const key = t.sampleType || 'Sample';
    const arr = groupedBySample.get(key) ?? [];
    arr.push(t);
    groupedBySample.set(key, arr);
  }

  const stickers = Array.from(groupedBySample.entries())
    .map(([sampleType, tests], idx) => {
      const codePayload = `${p.uid}-${idx + 1}`;
      const svg = renderCode128Svg(codePayload, { height: 24, showText: true, barWidth: 1.0 });
      const testCodes = tests.map((t) => t.groupCode).join(', ');
      const pageBreak = idx > 0 ? 'page-break-before:always;' : '';
      return `
        <div class="sticker" style="${pageBreak}width:${w}mm;height:${h}mm;padding:1.5mm 2mm;border:1px dashed #cbd5e1;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;justify-content:space-between;font-size:8pt;font-weight:700;line-height:1.1;">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:66%;">${esc(fullName)}</span>
            <span>${esc(p.age)}${esc(p.ageUnit[0])}/${esc(p.gender[0])}</span>
          </div>
          <div style="display:flex;justify-content:center;align-items:center;overflow:hidden;">${svg}</div>
          <div style="display:flex;justify-content:space-between;font-size:7pt;color:#334155;">
            <span><strong>${esc(sampleType)}</strong></span>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%;">${esc(testCodes)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sample Labels - ${esc(p.uid)}</title>
  <style>
    @page { size: ${w}mm ${h}mm; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; }
    @media print { .sticker { border: none !important; } }
  </style>
</head>
<body>${stickers}</body>
</html>`;
}

export function buildCollectionSlipHtml(detail: VisitDetail, settings: LabSettings): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const barcodeSvg = renderCode128Svg(p.uid, { height: 28, showText: true, barWidth: 1.1 });

  const testRows = detail.visitTests
    .map(
      (vt, idx) => `
      <tr>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:600;">${esc(vt.groupName)} <span style="color:#64748b;font-weight:400;">(${esc(vt.groupCode)})</span></td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(vt.sampleType || 'Sample')}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${vt.sampleCollected ? 'Collected' : 'Pending'}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(vt.collectedBy || '-')}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sample Collection Slip - ${esc(detail.invoiceNo)}</title>
  <style>
    @page { size: A5 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #0f172a; background: #fff; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:8px;">
    <div>
      <div style="font-size:15px;font-weight:800;">${esc(settings.labName)}</div>
      <div style="font-size:11px;font-weight:700;letter-spacing:0.5px;color:#334155;">SAMPLE COLLECTION SLIP</div>
    </div>
    <div>${barcodeSvg}</div>
  </div>

  ${
    detail.isHomeCollection
      ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:4px;padding:6px 8px;margin-bottom:8px;">
           <strong>HOME COLLECTION</strong> ${detail.collectionSlot ? `• Slot: ${esc(detail.collectionSlot)}` : ''}
           ${detail.collectionAddress ? `<div>Address: ${esc(detail.collectionAddress)}</div>` : ''}
         </div>`
      : ''
  }

  <div style="display:flex;justify-content:space-between;margin-bottom:8px;border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;">
    <div>
      <div><strong>Patient:</strong> ${esc(fullName)} (${esc(p.age)} ${esc(p.ageUnit)} / ${esc(p.gender)})</div>
      <div><strong>Mobile:</strong> ${esc(p.mobile || '-')}</div>
      <div><strong>Refer By:</strong> ${esc(detail.refererName || 'SELF')}</div>
    </div>
    <div style="text-align:right;">
      <div><strong>UID:</strong> ${esc(p.uid)}</div>
      <div><strong>Invoice:</strong> ${esc(detail.invoiceNo)}</div>
      <div><strong>Date:</strong> ${esc(formatDateTime(detail.visitDate))}</div>
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <thead>
      <tr style="background:#f1f5f9;border-top:1px solid #94a3b8;border-bottom:1px solid #94a3b8;">
        <th style="text-align:left;padding:5px 6px;">#</th>
        <th style="text-align:left;padding:5px 6px;">Test</th>
        <th style="text-align:left;padding:5px 6px;">Container / Sample</th>
        <th style="text-align:left;padding:5px 6px;">Status</th>
        <th style="text-align:left;padding:5px 6px;">Collected By</th>
      </tr>
    </thead>
    <tbody>${testRows}</tbody>
  </table>

  <div style="display:flex;justify-content:space-between;font-size:10px;color:#475569;margin-top:16px;padding-top:8px;border-top:1px dashed #cbd5e1;">
    <span>Phlebotomist Sign: ____________________</span>
    <span>Collection Time: ____________________</span>
  </div>
</body>
</html>`;
}

export function buildQcReportHtml(control: QcControl, entries: QcEntry[], settings: LabSettings): string {
  const rows = entries
    .map(
      (e) => `
      <tr>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(e.runDate)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;">${e.measuredValue} ${esc(control.unit)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${e.zScore.toFixed(2)} SD</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;color:${e.status === 'reject_3s' ? '#dc2626' : e.status === 'warning_2s' ? '#d97706' : '#16a34a'};">${esc(e.status)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(e.note || '-')}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>QC Report - ${esc(control.testName)} ${esc(control.parameterName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #0f172a; background: #fff; }
  </style>
</head>
<body>
  <div style="border-bottom:2px solid #1e4fc2;padding-bottom:8px;margin-bottom:10px;">
    <div style="font-size:18px;font-weight:800;color:#1e4fc2;">${esc(settings.labName)}</div>
    <div style="font-size:12px;font-weight:700;color:#334155;">INTERNAL QUALITY CONTROL (LEVEY-JENNINGS) REPORT</div>
  </div>

  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;border:1px solid #cbd5e1;border-radius:4px;padding:8px;margin-bottom:12px;background:#f8fafc;">
    <div><strong>Test / Parameter:</strong> ${esc(control.testName)} — ${esc(control.parameterName)}</div>
    <div><strong>Level:</strong> ${esc(control.controlLevel)}</div>
    <div><strong>Lot Number:</strong> ${esc(control.lotNumber || '-')}</div>
    <div><strong>Target Mean:</strong> ${control.targetMean} ${esc(control.unit)}</div>
    <div><strong>Target 1SD:</strong> ${control.sd} ${esc(control.unit)}</div>
    <div><strong>Total Runs:</strong> ${entries.length}</div>
  </div>

  <table style="width:100%;border-collapse:collapse;">
    <thead>
      <tr style="background:#e2e8f0;">
        <th style="text-align:left;padding:6px;">Run Date</th>
        <th style="text-align:left;padding:6px;">Measured Value</th>
        <th style="text-align:left;padding:6px;">Z-Score</th>
        <th style="text-align:left;padding:6px;">Westgard Status</th>
        <th style="text-align:left;padding:6px;">Note</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}
