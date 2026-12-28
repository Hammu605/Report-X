import type { InvoiceHeaderConfig, InvoiceHeaderLine, LabSettings, PageSetupSignatory } from '../../shared/types';

export const FONT_SIZE_OPTIONS = [8, 9, 10, 11, 12, 13] as const;

export const LINE_SPACING_OPTIONS = [
  { label: 'Default', value: 0 },
  { label: '0.8×', value: 0.8 },
  { label: '0.9×', value: 0.9 },
  { label: '1.0×', value: 1.0 },
  { label: '1.1×', value: 1.1 },
  { label: '1.2×', value: 1.2 },
  { label: '1.3×', value: 1.3 },
  { label: '1.4×', value: 1.4 },
  { label: '1.5×', value: 1.5 },
];

export const WATERMARK_FONT_OPTIONS = [
  'Arial, Helvetica, sans-serif',
  'Segoe UI',
  'Times New Roman',
  'Georgia',
  'Roboto',
  'Courier New',
] as const;

export const DEFAULT_INVOICE_LINE = (text = ''): InvoiceHeaderLine => ({
  text,
  fontSizePx: 14,
  bold: true,
  italic: false,
  underline: false,
  align: 'left',
  color: '#0f172a',
});

export function parseSignatoriesState(settings: LabSettings): PageSetupSignatory[] {
  try {
    const raw = settings.signatoriesJson ? JSON.parse(settings.signatoriesJson) : [];
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((s) => ({
        signatureImageDataUrl: String(s?.signatureImageDataUrl ?? ''),
        title: String(s?.title ?? ''),
        subTitle: String(s?.subTitle ?? ''),
        hideOnLetterhead: Boolean(s?.hideOnLetterhead),
      }));
    }
  } catch {
    // ignore malformed json
  }
  const initial: PageSetupSignatory[] = [
    {
      signatureImageDataUrl: settings.signatureDataUrl || '',
      title: settings.doctorName || 'Dr. Pathologist, MD',
      subTitle: settings.doctorQualification || 'Consultant Pathologist',
    },
  ];
  if (settings.dualSignatureEnabled) {
    initial.push({
      signatureImageDataUrl: settings.techSignatureDataUrl || '',
      title: settings.techName || 'Lab Technician',
      subTitle: settings.techQualification || 'DMLT',
    });
  }
  return initial;
}

function parseLineItems(rawList: unknown): InvoiceHeaderLine[] {
  if (!Array.isArray(rawList)) return [];
  return rawList.map((l: Record<string, unknown>) => ({
    text: String(l?.text ?? ''),
    fontSizePx: Math.min(72, Math.max(8, Number(l?.fontSizePx) || 14)),
    fontFamily: l?.fontFamily ? String(l.fontFamily) : 'Arial',
    bold: Boolean(l?.bold),
    italic: Boolean(l?.italic),
    underline: Boolean(l?.underline),
    align: (l?.align === 'center' || l?.align === 'right' ? l.align : 'left') as 'left' | 'center' | 'right',
    color: String(l?.color ?? '#0f172a'),
  }));
}

export function parseInvoiceState(settings: LabSettings): InvoiceHeaderConfig {
  try {
    const raw = settings.invoiceHeaderJson ? JSON.parse(settings.invoiceHeaderJson) : null;
    if (
      raw &&
      typeof raw === 'object' &&
      (raw.logoImageDataUrl ||
        raw.logoDataUrl ||
        Array.isArray(raw.headerTexts) ||
        Array.isArray(raw.footerTexts))
    ) {
      const rawHeight =
        raw.headerHeightCm ?? (Number.isFinite(Number(raw.headerHeightPx)) ? Number(raw.headerHeightPx) / 37.8 : 2.6);
      const rawPad =
        raw.headerPaddingMm ?? (Number.isFinite(Number(raw.innerMarginPx)) ? Number(raw.innerMarginPx) / 3.78 : 4);
      const rawFooterH = raw.footerHeightCm ?? 0;
      const rawFooterPad = raw.footerPaddingMm ?? 2;
      return {
        logoImageDataUrl: String(raw.logoImageDataUrl ?? raw.logoDataUrl ?? ''),
        logoSide: raw.logoSide === 'right' ? 'right' : 'left',
        headerHeightCm: Math.min(8, Math.max(1, Number(rawHeight) || 2.6)),
        headerPaddingMm: Math.min(25, Math.max(0, Number(rawPad) || 4)),
        headerTexts: parseLineItems(raw.headerTexts),
        footerHeightCm: Number.isFinite(Number(rawFooterH)) ? Math.min(8, Math.max(0, Number(rawFooterH))) : 0,
        footerPaddingMm: Number.isFinite(Number(rawFooterPad)) ? Math.min(25, Math.max(0, Number(rawFooterPad))) : 2,
        footerTexts: parseLineItems(raw.footerTexts),
        pageTopMarginMm: Number.isFinite(Number(raw.pageTopMarginMm)) ? Math.min(45, Math.max(0, Number(raw.pageTopMarginMm))) : 6,
        pageBottomMarginMm: Number.isFinite(Number(raw.pageBottomMarginMm)) ? Math.min(45, Math.max(0, Number(raw.pageBottomMarginMm))) : 6,
        pageLeftMarginMm: Number.isFinite(Number(raw.pageLeftMarginMm)) ? Math.min(40, Math.max(0, Number(raw.pageLeftMarginMm))) : 8,
        pageRightMarginMm: Number.isFinite(Number(raw.pageRightMarginMm)) ? Math.min(40, Math.max(0, Number(raw.pageRightMarginMm))) : 8,
      };
    }
  } catch {
    // ignore malformed json
  }
  return {
    logoImageDataUrl: settings.logoDataUrl || '',
    logoSide: 'left',
    headerHeightCm: 2.6,
    headerPaddingMm: 4,
    headerTexts: [
      { ...DEFAULT_INVOICE_LINE(settings.labName || 'Diagnostic Laboratory'), fontSizePx: 18, bold: true },
      { ...DEFAULT_INVOICE_LINE(settings.address || ''), fontSizePx: 11, bold: false, color: '#475569' },
      { ...DEFAULT_INVOICE_LINE(settings.phones ? `Ph: ${settings.phones}` : ''), fontSizePx: 11, bold: false, color: '#475569' },
    ].filter((l) => l.text.trim().length > 0),
    footerHeightCm: 0,
    footerPaddingMm: 2,
    footerTexts: settings.footerText
      ? [{ ...DEFAULT_INVOICE_LINE(settings.footerText), fontSizePx: 10, bold: false, align: 'center', color: '#475569' }]
      : [],
    pageTopMarginMm: 6,
    pageBottomMarginMm: 6,
    pageLeftMarginMm: 8,
    pageRightMarginMm: 8,
  };
}


export const PADDING_MM_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20] as const;

export const CM_DIMENSION_OPTIONS: ReadonlyArray<number> = Array.from(
  { length: 22 },
  (_, idx) => Number((idx * 0.5).toFixed(1)),
);

export const INVOICE_HEIGHT_CM_OPTIONS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8] as const;

export const INVOICE_MARGIN_MM_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15] as const;

export const INVOICE_FONT_OPTIONS = [
  'Arial',
  'Helvetica',
  'Georgia',
  'Times New Roman',
  'Trebuchet MS',
  'Verdana',
  'Tahoma',
  'Calibri',
  'Courier New',
] as const;

export const INVOICE_FONT_SIZE_OPTIONS = [
  10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 42, 48, 54, 60, 72,
] as const;
