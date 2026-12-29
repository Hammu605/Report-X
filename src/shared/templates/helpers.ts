import type {
  InvoiceHeaderConfig,
  LabLetterheadTemplate,
  LabSettings,
  PageSetupSignatory,
  ReportPrintOptions,
  RowDensity,
  VisitDetail,
  VisitTestDetail,
} from '../types';

export interface ResolvedPageConfig {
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
  innerHeightMm: number;
}

export function esc(value: string | number | null | undefined): string {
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

const ALLOWED_RICH_TAGS = new Set([
  'p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's',
  'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'h3', 'h4', 'blockquote', 'hr',
]);

const ALLOWED_RICH_STYLES = new Set([
  'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-align',
  'color', 'background-color', 'border', 'border-collapse', 'border-top',
  'border-bottom', 'border-left', 'border-right', 'padding', 'margin',
  'width', 'min-width', 'vertical-align', 'line-height',
]);

function sanitizeInlineStyle(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const rule of rawStyle.split(';')) {
    const colon = rule.indexOf(':');
    if (colon <= 0) continue;
    const prop = rule.slice(0, colon).trim().toLowerCase();
    const val = rule.slice(colon + 1).trim();
    if (!ALLOWED_RICH_STYLES.has(prop) || !val) continue;
    if (/url\s*\(|expression\s*\(|javascript:|vbscript:|behavior:|@import|[\\<>"']/i.test(val)) continue;
    safeParts.push(`${prop}:${val}`);
  }
  return safeParts.join(';');
}

/**
 * Pure allowlist HTML sanitizer safe across Node (Vitest), Electron, and Browser.
 * Strips `<script>`, `<style>`, `<iframe>`, event handlers, and `javascript:` URLs.
 */
export function sanitizeRichHtml(raw: string | null | undefined): string {
  const input = String(raw ?? '');
  if (!input.trim()) return '';
  let cleaned = input
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|noscript|textarea)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|svg|math|meta|link|base)[^>]*\/?\s*>/gi, '');

  cleaned = cleaned.replace(/<\s*(\/?)\s*([a-zA-Z0-9]+)((?:\s+[^<>]*)?)\s*(\/?)>/g, (_m, slash: string, rawTag: string, rawAttrs: string, selfClose: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_RICH_TAGS.has(tag)) return '';
    if (slash) return tag === 'br' || tag === 'hr' ? '' : `</${tag}>`;
    if (tag === 'br' || tag === 'hr') return `<${tag} />`;

    const keptAttrs: string[] = [];
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(rawAttrs || '')) !== null) {
      const attrName = am[1].toLowerCase();
      const attrVal = am[2] ?? am[3] ?? am[4] ?? '';
      if (attrName.startsWith('on')) continue;
      if (attrName === 'style') {
        const safeCss = sanitizeInlineStyle(attrVal);
        if (safeCss) keptAttrs.push(`style="${esc(safeCss)}"`);
      } else if ((attrName === 'colspan' || attrName === 'rowspan') && /^\d{1,2}$/.test(attrVal)) {
        keptAttrs.push(`${attrName}="${attrVal}"`);
      } else if (attrName === 'align' && /^(left|center|right|justify)$/i.test(attrVal)) {
        keptAttrs.push(`style="text-align:${attrVal.toLowerCase()}"`);
      }
    }
    if (tag === 'table' && !keptAttrs.some((a) => a.includes('border-collapse'))) {
      const existingStyleIdx = keptAttrs.findIndex((a) => a.startsWith('style="'));
      const baseTableCss = 'border-collapse:collapse;width:100%;margin:4px 0';
      if (existingStyleIdx >= 0) {
        keptAttrs[existingStyleIdx] = keptAttrs[existingStyleIdx].replace(/"$/, `;${baseTableCss}"`);
      } else {
        keptAttrs.push(`style="${baseTableCss}"`);
      }
    }
    return `<${tag}${keptAttrs.length ? ` ${keptAttrs.join(' ')}` : ''}${selfClose ? ' /' : ''}>`;
  });
  return cleaned;
}

export function looksLikeRichHtml(raw: string | null | undefined): boolean {
  return /<\/?(?:p|div|br|b|strong|i|em|u|s|ul|ol|li|table|thead|tbody|tr|th|td|span|h[34]|blockquote|hr)\b/i.test(
    String(raw ?? ''),
  );
}

export function safeNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function safeHexColor(val: unknown, fallback = '#0f172a'): string {
  const s = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

export function sanitizeFontFamily(raw: string | undefined, fallback = 'Arial, Helvetica, sans-serif'): string {
  const chosenFont = String(raw ?? '').trim().replace(/[^a-zA-Z0-9\s,\-]/g, '');
  if (!chosenFont) return fallback;
  return chosenFont.includes(',') ? chosenFont : `'${chosenFont}', Arial, Helvetica, sans-serif`;
}

export function formatDateTime(iso?: string | null): string {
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

export function formatMoney(n: number): string {
  return `₹${(Number(n) || 0).toFixed(2)}`;
}

export function parseSignatories(raw?: string): PageSetupSignatory[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        signatureImageDataUrl: String(item?.signatureImageDataUrl ?? ''),
        title: String(item?.title ?? ''),
        subTitle: String(item?.subTitle ?? ''),
        hideOnLetterhead: Boolean(item?.hideOnLetterhead),
      }))
      .filter((s) => Boolean(s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim()));
  } catch {
    return [];
  }
}

function sanitizeInvoiceLines(rawList: unknown): InvoiceHeaderConfig['headerTexts'] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((line: Record<string, unknown>) => ({
    text: String(line?.text ?? ''),
    fontSizePx: safeNum(line?.fontSizePx, 14, 8, 72),
    fontFamily: line?.fontFamily ? sanitizeFontFamily(String(line.fontFamily)) : undefined,
    bold: Boolean(line?.bold),
    italic: Boolean(line?.italic),
    underline: Boolean(line?.underline),
    align: (line?.align === 'center' || line?.align === 'right' ? line.align : 'left') as 'left' | 'center' | 'right',
    color: safeHexColor(line?.color, '#0f172a'),
  }));
}

export function parseInvoiceHeader(raw?: string): InvoiceHeaderConfig | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const logoImageDataUrl = String(parsed.logoImageDataUrl ?? parsed.logoDataUrl ?? '');
    const logoSide = parsed.logoSide === 'right' ? 'right' : 'left';
    const rawHeightCm =
      parsed.headerHeightCm ?? (Number.isFinite(Number(parsed.headerHeightPx)) ? Number(parsed.headerHeightPx) / 37.8 : 2.5);
    const rawPadMm =
      parsed.headerPaddingMm ?? (Number.isFinite(Number(parsed.innerMarginPx)) ? Number(parsed.innerMarginPx) / 3.78 : 3);
    const headerHeightCm = safeNum(rawHeightCm, 2.5, 0.5, 10);
    const headerPaddingMm = safeNum(rawPadMm, 3, 0, 30);
    const footerHeightCm = safeNum(parsed.footerHeightCm, 0, 0, 8);
    const footerPaddingMm = safeNum(parsed.footerPaddingMm, 2, 0, 25);
    const pageTopMarginMm = safeNum(parsed.pageTopMarginMm, 6, 0, 45);
    const pageBottomMarginMm = safeNum(parsed.pageBottomMarginMm, 6, 0, 45);
    const pageLeftMarginMm = safeNum(parsed.pageLeftMarginMm, 8, 0, 40);
    const pageRightMarginMm = safeNum(parsed.pageRightMarginMm, 8, 0, 40);
    const headerTexts = sanitizeInvoiceLines(parsed.headerTexts);
    const footerTexts = sanitizeInvoiceLines(parsed.footerTexts);
    if (
      !logoImageDataUrl &&
      !headerTexts.some((l) => l.text.trim()) &&
      !footerTexts.some((l) => l.text.trim())
    ) {
      return null;
    }
    return {
      logoImageDataUrl,
      logoSide,
      headerHeightCm,
      headerPaddingMm,
      headerTexts,
      footerHeightCm,
      footerPaddingMm,
      footerTexts,
      pageTopMarginMm,
      pageBottomMarginMm,
      pageLeftMarginMm,
      pageRightMarginMm,
    };
  } catch {
    return null;
  }
}

/**
 * Parses multi-letterhead reference templates with automatic backwards-compatible
 * migration from legacy single `fullPageImageDataUrl`.
 */
export function parseLetterheadTemplates(settings: Pick<
  LabSettings,
  'letterheadTemplatesJson' | 'fullPageImageDataUrl' | 'headerHeightMm' | 'footerHeightMm' | 'sidePaddingMm'
>): LabLetterheadTemplate[] {
  const raw = settings.letterheadTemplatesJson;
  if (raw && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
          .filter((item) => item && typeof item === 'object' && String(item.imageDataUrl ?? '').trim().length > 0)
          .map((item, idx) => ({
            id: String(item.id || `lh-${idx + 1}`),
            name: String(item.name || `Letterhead ${idx + 1}`).trim() || `Letterhead ${idx + 1}`,
            imageDataUrl: String(item.imageDataUrl ?? ''),
            topMarginMm: safeNum(item.topMarginMm, 30, 0, 120),
            bottomMarginMm: safeNum(item.bottomMarginMm, 20, 0, 120),
            leftMarginMm: safeNum(item.leftMarginMm, 8, 0, 60),
            rightMarginMm: safeNum(item.rightMarginMm, 8, 0, 60),
          }));
      }
    } catch {
      // ignore malformed JSON
    }
  }
  const legacyUrl = (settings.fullPageImageDataUrl ?? '').trim();
  if (legacyUrl) {
    return [
      {
        id: 'default-lab-lh',
        name: 'Lab Letterhead',
        imageDataUrl: legacyUrl,
        topMarginMm: safeNum(settings.headerHeightMm, 30, 0, 120),
        bottomMarginMm: safeNum(settings.footerHeightMm, 20, 0, 120),
        leftMarginMm: safeNum(settings.sidePaddingMm, 8, 0, 60),
        rightMarginMm: safeNum(settings.sidePaddingMm, 8, 0, 60),
      },
    ];
  }
  return [];
}

export function resolvePageConfig(
  settings: LabSettings,
  letterhead: boolean,
  compactDigital = false,
  overrides?: { leftMarginMm?: number; rightMarginMm?: number; topMarginMm?: number; bottomMarginMm?: number },
): ResolvedPageConfig {
  const density: RowDensity = settings.rowDensity ?? 'normal';
  const rowPadY = density === 'compact' ? '2px' : density === 'spacious' ? '6px' : '3.5px';
  const accentColor = safeHexColor(settings.accentColor, '#1e4fc2');
  const fontSizePt = Math.min(14, Math.max(8, Number(settings.fontSizePt) || 11));
  const usePx = settings.fontSizePx !== undefined && Number(settings.fontSizePx) > 0;
  const clampedPx = usePx ? Math.min(14, Math.max(8, Number(settings.fontSizePx))) : 0;
  const fontSizeCss = usePx ? `${clampedPx}px` : `${fontSizePt}pt`;
  const lineHeightCss =
    settings.lineSpacing !== undefined && Number(settings.lineSpacing) > 0
      ? String(Math.min(2, Math.max(0.8, Number(settings.lineSpacing))))
      : '1.35';
  const resolvedFont = sanitizeFontFamily(settings.fontFamily || 'Arial', 'Arial, Helvetica, sans-serif');

  const fullPageImageDataUrl = (settings.fullPageImageDataUrl ?? '').trim();
  const hasFullPageLetterhead = Boolean(!compactDigital && letterhead && fullPageImageDataUrl);
  const useUnifiedMargins = settings.headerHeightMm !== undefined;

  // Digital QR PDFs (compactDigital) and Blank Paper prints never leave pre-printed stationery gaps.
  const useStationeryGap = !compactDigital && (!letterhead || hasFullPageLetterhead);
  const marginTopMm =
    overrides?.topMarginMm !== undefined
      ? safeNum(overrides.topMarginMm, 8, 0, 120)
      : useStationeryGap
        ? useUnifiedMargins
          ? Math.max(0, Number(settings.headerHeightMm) || 0)
          : (settings.letterheadTopMarginMm ?? 36)
        : Math.min(20, Math.max(4, Number(settings.marginTopMm ?? 8)));
  const marginBottomMm =
    overrides?.bottomMarginMm !== undefined
      ? safeNum(overrides.bottomMarginMm, 8, 0, 120)
      : useStationeryGap
        ? useUnifiedMargins
          ? Math.max(0, Number(settings.footerHeightMm) || 0)
          : (settings.letterheadBottomMarginMm ?? 22)
        : Math.min(24, Math.max(4, Number(settings.marginBottomMm ?? 10)));
  const sidePad = Math.max(0, Number(settings.sidePaddingMm) || 0);
  const marginLeftMm =
    overrides?.leftMarginMm !== undefined
      ? safeNum(overrides.leftMarginMm, 8, 0, 60)
      : useUnifiedMargins
        ? sidePad
        : letterhead
          ? (settings.marginLeftMm ?? 12)
          : (settings.letterheadLeftMarginMm ?? 12);
  const marginRightMm =
    overrides?.rightMarginMm !== undefined
      ? safeNum(overrides.rightMarginMm, 8, 0, 60)
      : useUnifiedMargins
        ? sidePad
        : letterhead
          ? (settings.marginRightMm ?? 12)
          : (settings.letterheadRightMarginMm ?? 12);

  const paperSize = settings.paperSize ?? 'A4';
  const orientation = settings.orientation ?? 'portrait';
  const pageDims =
    paperSize === 'A5'
      ? [148, 210]
      : paperSize === 'Letter'
        ? [216, 279]
        : [210, 297];
  const fullHeightMm = orientation === 'landscape' ? pageDims[0] : pageDims[1];
  const innerHeightMm = Math.max(110, Math.round(fullHeightMm - marginTopMm - marginBottomMm - 6));

  return {
    paperSize,
    orientation,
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
    hasFullPageLetterhead,
    fullPageImageDataUrl,
    innerHeightMm,
  };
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
