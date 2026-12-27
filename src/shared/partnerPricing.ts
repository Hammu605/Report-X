import type { BarcodeSheetDefaults, Referer, ShareMessageTemplates } from './types';

export const PARTNER_RECOVERY_DAYS = 7;
export const PARTNER_RECOVERY_MS = PARTNER_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

export function isRefererRecoveryExpired(deletedAt?: string | null, nowMs = Date.now()): boolean {
  if (!deletedAt) return false;
  const deletedMs = Date.parse(deletedAt);
  if (Number.isNaN(deletedMs)) return false;
  return nowMs - deletedMs >= PARTNER_RECOVERY_MS;
}

export function getRefererRecoveryRemainingDays(deletedAt?: string | null, nowMs = Date.now()): number {
  if (!deletedAt) return PARTNER_RECOVERY_DAYS;
  const deletedMs = Date.parse(deletedAt);
  if (Number.isNaN(deletedMs)) return PARTNER_RECOVERY_DAYS;
  const remainingMs = deletedMs + PARTNER_RECOVERY_MS - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.min(PARTNER_RECOVERY_DAYS, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export interface PartnerEffectivePriceResult {
  unitPrice: number;
  discountBadgeLabel: string | null;
  pricingMode: 'standard' | 'percent_off' | 'fixed_partner';
}

/**
 * Mirrors Reportify Pro's 3-mode referral partner pricing rules:
 * 1) Partner Price disabled/OFF -> standard MRP
 * 2) Partner Price ON + discountPercent > 0 -> percentage discount off standard MRP
 * 3) Partner Price ON + discountPercent == 0 -> fixed catalogue partnerPrice (fallback to MRP if 0)
 */
export function resolvePartnerLinePrice(
  mrp: number,
  fixedPartnerPrice: number,
  partnerPriceActive: boolean,
  partnerDiscountPercent = 0,
): PartnerEffectivePriceResult {
  const safeMrp = Math.max(0, Number(mrp) || 0);
  const safeFixed = Math.max(0, Number(fixedPartnerPrice) || 0);
  const safePct = Math.min(100, Math.max(0, Number(partnerDiscountPercent) || 0));

  if (!partnerPriceActive) {
    return {
      unitPrice: safeMrp,
      discountBadgeLabel: null,
      pricingMode: 'standard',
    };
  }

  if (safePct > 0) {
    const discounted = Math.round(safeMrp * (1 - safePct / 100) * 100) / 100;
    return {
      unitPrice: Math.max(0, discounted),
      discountBadgeLabel: `${Number.isInteger(safePct) ? safePct : safePct.toFixed(1)}% off`,
      pricingMode: 'percent_off',
    };
  }

  return {
    unitPrice: safeFixed > 0 ? safeFixed : safeMrp,
    discountBadgeLabel: safeFixed > 0 && safeFixed < safeMrp ? 'Partner Rate' : null,
    pricingMode: 'fixed_partner',
  };
}

export function getRefererPricingConfig(ref: Referer | null | undefined): {
  autoEnablePartnerPrice: boolean;
  discountPercent: number;
} {
  if (!ref) return { autoEnablePartnerPrice: false, discountPercent: 0 };
  return {
    autoEnablePartnerPrice: Boolean(ref.partnerPriceEnabled),
    discountPercent: Math.min(100, Math.max(0, Number(ref.partnerDiscountPercent) || 0)),
  };
}

export const DEFAULT_SHARE_MESSAGE_TEMPLATES: ShareMessageTemplates = {
  whatsappReport:
    'Hello {patientName}, your lab report from {labName} (UID: {uid}, Bill: {invoiceNo}) is ready.\n\nView / Download PDF: {reportUrl}',
  whatsappInvoice:
    'Hello {patientName}, thank you for visiting {labName}.\nBill No: {invoiceNo}\nTotal: {total}\nPaid: {paid}\nBalance: {balance}',
  emailSubject: 'Lab Report Ready — {patientName} ({uid}) | {labName}',
  emailBody:
    'Dear {patientName},\n\nYour diagnostic report for {tests} from {labName} is ready.\nAccess your verified report online: {reportUrl}\n\nRegards,\n{labName}',
};

export function parseShareMessageTemplates(raw?: string): ShareMessageTemplates {
  if (!raw || !raw.trim()) return { ...DEFAULT_SHARE_MESSAGE_TEMPLATES };
  try {
    const parsed = JSON.parse(raw) as Partial<ShareMessageTemplates>;
    return {
      whatsappReport:
        String(parsed.whatsappReport ?? '').trim() || DEFAULT_SHARE_MESSAGE_TEMPLATES.whatsappReport,
      whatsappInvoice:
        String(parsed.whatsappInvoice ?? '').trim() || DEFAULT_SHARE_MESSAGE_TEMPLATES.whatsappInvoice,
      emailSubject:
        String(parsed.emailSubject ?? '').trim() || DEFAULT_SHARE_MESSAGE_TEMPLATES.emailSubject,
      emailBody:
        String(parsed.emailBody ?? '').trim() || DEFAULT_SHARE_MESSAGE_TEMPLATES.emailBody,
    };
  } catch {
    return { ...DEFAULT_SHARE_MESSAGE_TEMPLATES };
  }
}

export function renderShareTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => vars[key] ?? '');
}

export const DEFAULT_BARCODE_SHEET: BarcodeSheetDefaults = {
  preset: '2x5',
  rows: 5,
  cols: 2,
  labelWidthMm: 85,
  labelHeightMm: 48,
  topMarginMm: 12,
  leftMarginMm: 12,
  colGapMm: 8,
  rowGapMm: 6,
  barcodeWidthMm: 55,
  barcodeHeightMm: 15,
  customLabName: '',
  lastEndNumber: 100000,
};

export function parseBarcodeSheetDefaults(raw?: string, fallbackLabName = ''): BarcodeSheetDefaults {
  if (!raw || !raw.trim()) {
    return { ...DEFAULT_BARCODE_SHEET, customLabName: fallbackLabName };
  }
  try {
    const p = JSON.parse(raw) as Partial<BarcodeSheetDefaults>;
    const preset = p.preset === '3x7' || p.preset === 'custom' ? p.preset : '2x5';
    return {
      preset,
      rows: Math.min(20, Math.max(1, Number(p.rows) || (preset === '3x7' ? 7 : 5))),
      cols: Math.min(10, Math.max(1, Number(p.cols) || (preset === '3x7' ? 3 : 2))),
      labelWidthMm: Math.min(180, Math.max(15, Number(p.labelWidthMm) || (preset === '3x7' ? 63 : 85))),
      labelHeightMm: Math.min(120, Math.max(10, Number(p.labelHeightMm) || (preset === '3x7' ? 36 : 48))),
      topMarginMm: Math.min(50, Math.max(0, Number(p.topMarginMm) ?? 12)),
      leftMarginMm: Math.min(50, Math.max(0, Number(p.leftMarginMm) ?? 12)),
      colGapMm: Math.min(30, Math.max(0, Number(p.colGapMm) ?? 6)),
      rowGapMm: Math.min(30, Math.max(0, Number(p.rowGapMm) ?? 4)),
      barcodeWidthMm: Math.min(120, Math.max(15, Number(p.barcodeWidthMm) || 55)),
      barcodeHeightMm: Math.min(50, Math.max(6, Number(p.barcodeHeightMm) || 15)),
      customLabName: String(p.customLabName ?? fallbackLabName),
      lastEndNumber: Math.max(0, Number(p.lastEndNumber) || 100000),
    };
  } catch {
    return { ...DEFAULT_BARCODE_SHEET, customLabName: fallbackLabName };
  }
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10_000_000);
  const lakh = Math.floor((num % 10_000_000) / 100_000);
  const thousand = Math.floor((num % 100_000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const rem = num % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ').trim();
}

export function formatRupeesInWords(amount: number): string {
  const safe = Math.max(0, Math.round((Number(amount) || 0) * 100) / 100);
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);
  const rupeePart = `Rupees ${integerToIndianWords(rupees)}`;
  if (paise > 0) {
    return `${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeePart} Only`;
}
