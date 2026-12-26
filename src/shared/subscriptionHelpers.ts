import type {
  BillingConfig,
  SubscriptionAccessEvaluation,
  SubscriptionPlanOption,
  SubscriptionRecord,
} from './subscriptionTypes';
import type { PaymentMode } from './types';

export const ADMIN_EMAIL = 'harman56605@gmail.com';
export const CONTRIBUTOR_EMAILS = [
  'manjeetdhiman839@gmail.com',
  'manjeetdhiman840@gmail.com',
] as const;
export const CONTRIBUTOR_EMAIL = CONTRIBUTOR_EMAILS[0];
export const TRIAL_DURATION_DAYS = 7;
export const TRIAL_DURATION_MS = TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000;
export const MAX_TRIAL_ACCOUNTS_PER_DEVICE = 2;
export const DEFAULT_MONTHLY_PRICE_INR = 350;
export const DEFAULT_PRICE_90_DAYS_INR = 1260;
export const DEFAULT_PRICE_365_DAYS_INR = 4999;
export const PAYMENT_MODE_OPTIONS: readonly PaymentMode[] = [
  'Cash',
  'UPI',
  'Card',
  'Net Banking',
  'Bank Transfer',
  'Cheque',
  'Other',
];
export const DEFAULT_ACCEPTED_PAYMENT_METHODS =
  'Cash, UPI (GPay / PhonePe / Paytm), Card, Net Banking / NEFT / IMPS, Cheque';

const UPI_ID_REGEX = /^[A-Za-z0-9._-]{2,256}@[A-Za-z0-9.-]{2,64}$/;
const UTR_REGEX = /^[A-Z0-9-]{8,36}$/;

export const DEFAULT_BILLING_CONFIG: BillingConfig = {
  upiId: '',
  payeeName: 'Report-X Subscription',
  monthlyPriceInr: DEFAULT_MONTHLY_PRICE_INR,
  price90DaysInr: DEFAULT_PRICE_90_DAYS_INR,
  price365DaysInr: DEFAULT_PRICE_365_DAYS_INR,
  supportPhone: '',
  instructions:
    'Pay using PhonePe / Google Pay / Paytm by scanning the QR or copying the UPI ID, then submit your 12-digit UTR number for quick activation.',
};

export function getBillingPlanOptions(cfg: BillingConfig): SubscriptionPlanOption[] {
  return [
    {
      id: '30d',
      label: '1 Month',
      days: 30,
      priceInr: Math.max(1, Math.round(Number(cfg.monthlyPriceInr) || DEFAULT_MONTHLY_PRICE_INR)),
    },
    {
      id: '90d',
      label: '90 Days',
      days: 90,
      priceInr: Math.max(1, Math.round(Number(cfg.price90DaysInr) || DEFAULT_PRICE_90_DAYS_INR)),
    },
    {
      id: '365d',
      label: '1 Year',
      days: 365,
      priceInr: Math.max(1, Math.round(Number(cfg.price365DaysInr) || DEFAULT_PRICE_365_DAYS_INR)),
    },
  ];
}

export function isAdminEmail(email?: string | null, emailVerified = true): boolean {
  return Boolean(emailVerified && email && email.trim().toLowerCase() === ADMIN_EMAIL);
}

export function isContributorEmail(email?: string | null, emailVerified = true): boolean {
  if (!emailVerified || !email) return false;
  const normalized = email.trim().toLowerCase();
  return CONTRIBUTOR_EMAILS.some((allowed) => allowed === normalized);
}

export function isValidUpiId(upiId: string): boolean {
  return UPI_ID_REGEX.test(upiId.trim());
}

export function formatUtrClean(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase().slice(0, 36);
}

export function isValidUtr(utr: string): boolean {
  return UTR_REGEX.test(formatUtrClean(utr));
}

/**
 * Computes subscription entitlement strictly from the verified Firebase Auth identity (`authEmail`, `emailVerified`)
 * and verified server timestamps. Never trusts mutable Firestore document `record.email`.
 */
export function evaluateSubscriptionAccess(
  record: SubscriptionRecord | null,
  authEmail: string | null | undefined,
  serverNowMs: number | null,
  emailVerified = true,
): SubscriptionAccessEvaluation {
  if (isAdminEmail(authEmail, emailVerified)) {
    return {
      allowed: true,
      isAdmin: true,
      reason: 'admin',
      daysRemaining: 9999,
      hoursRemaining: 9999 * 24,
      effectiveExpiryMs: null,
    };
  }

  if (!record || serverNowMs == null || !Number.isFinite(serverNowMs)) {
    return {
      allowed: false,
      isAdmin: false,
      reason: 'unverified',
      daysRemaining: 0,
      hoursRemaining: 0,
      effectiveExpiryMs: null,
    };
  }

  if (record.status === 'blocked') {
    return {
      allowed: false,
      isAdmin: false,
      reason: 'blocked',
      daysRemaining: 0,
      hoursRemaining: 0,
      effectiveExpiryMs: null,
    };
  }

  if (record.paidUntilMs != null && serverNowMs < record.paidUntilMs) {
    const remainingMs = Math.max(0, record.paidUntilMs - serverNowMs);
    return {
      allowed: true,
      isAdmin: false,
      reason: 'pro_active',
      daysRemaining: Math.ceil(remainingMs / (24 * 60 * 60 * 1000)),
      hoursRemaining: Math.ceil(remainingMs / (60 * 60 * 1000)),
      effectiveExpiryMs: record.paidUntilMs,
    };
  }

  if (record.plan === 'trial' && record.trialEndsAtMs != null && serverNowMs < record.trialEndsAtMs) {
    const remainingMs = Math.max(0, record.trialEndsAtMs - serverNowMs);
    return {
      allowed: true,
      isAdmin: false,
      reason: 'trial_active',
      daysRemaining: Math.ceil(remainingMs / (24 * 60 * 60 * 1000)),
      hoursRemaining: Math.ceil(remainingMs / (60 * 60 * 1000)),
      effectiveExpiryMs: record.trialEndsAtMs,
    };
  }

  const reason =
    record.paidUntilMs != null
      ? 'pro_expired'
      : record.plan === 'unpaid' && record.trialStartedAtMs == null
        ? 'device_limit'
        : 'trial_expired';

  return {
    allowed: false,
    isAdmin: false,
    reason,
    daysRemaining: 0,
    hoursRemaining: 0,
    effectiveExpiryMs: record.paidUntilMs ?? record.trialEndsAtMs,
  };
}

/**
 * Computes next `paidUntilMs` either by setting a fixed duration from `serverNowMs` (`'set'`,
 * preventing accidental double-tap stacking like 30+30=60d) or by extending on top of existing
 * active days (`'extend'`) for early renewals.
 */
export function computeNextPaidUntilMs(
  serverNowMs: number,
  currentPaidUntilMs: number | null | undefined,
  durationDays: number,
  mode: 'set' | 'extend' = 'set',
): number {
  const days = Math.max(1, Math.round(durationDays));
  const baseMs = mode === 'extend' ? Math.max(serverNowMs, currentPaidUntilMs ?? 0) : serverNowMs;
  return baseMs + days * 24 * 60 * 60 * 1000;
}

/**
 * Reverts a Pro account cleanly back to its original 7-day trial (if still active) or expired
 * state while keeping `trialStartedAt` untouched so free trial time can never be reset/abused.
 */
export function computeRevertedSubscriptionState(
  record: Pick<SubscriptionRecord, 'trialStartedAtMs'>,
  serverNowMs: number,
): { plan: 'trial' | 'unpaid'; status: 'active' | 'expired'; paidUntilMs: null } {
  if (record.trialStartedAtMs != null) {
    const stillInTrial = serverNowMs < record.trialStartedAtMs + TRIAL_DURATION_MS;
    return {
      plan: 'trial',
      status: stillInTrial ? 'active' : 'expired',
      paidUntilMs: null,
    };
  }
  return {
    plan: 'unpaid',
    status: 'expired',
    paidUntilMs: null,
  };
}

/**
 * Generates an encoded NPCI UPI deep link (`upi://pay?...`) guaranteed <= 78 UTF-8 bytes
 * so Version 4-L QR SVG rendering never overflows or throws. Returns `null` if invalid/oversized.
 */
export function buildGenericUpiUri(params: {
  upiId: string;
  payeeName?: string;
  amountInr: number;
  transactionNote?: string | null;
}): string | null {
  const pa = params.upiId.trim();
  if (!isValidUpiId(pa)) return null;
  const rawAmt = Math.max(0.01, Math.round((Number(params.amountInr) || 0) * 100) / 100);
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) return null;
  const amountStr = Number.isInteger(rawAmt) ? String(rawAmt) : rawAmt.toFixed(2).replace(/\.?0+$/, '');
  const rawName = (params.payeeName || 'Report-X').replace(/[^A-Za-z0-9 ._-]/g, '').trim() || 'Report-X';
  const enc = new TextEncoder();

  const buildUri = (pn: string, tn?: string) => {
    const base = `upi://pay?pa=${encodeURIComponent(pa)}&pn=${encodeURIComponent(pn)}&am=${amountStr}&cu=INR`;
    return tn ? `${base}&tn=${encodeURIComponent(tn)}` : base;
  };

  let uri = buildUri(rawName.slice(0, 20));
  if (enc.encode(uri).length > 78) {
    uri = buildUri('ReportX');
  }
  const cleanNote = (params.transactionNote || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 14);
  if (cleanNote && enc.encode(uri).length <= 78) {
    const withNote = `${uri}&tn=${cleanNote}`;
    if (enc.encode(withNote).length <= 78) {
      uri = withNote;
    }
  }
  if (enc.encode(uri).length <= 78) return uri;

  const minimal = `upi://pay?pa=${encodeURIComponent(pa)}&am=${amountStr}&cu=INR`;
  return enc.encode(minimal).length <= 78 ? minimal : null;
}

export function buildUpiPaymentUri(
  cfg: BillingConfig,
  userEmail?: string | null,
  amountOverrideInr?: number,
): string | null {
  const amount = Math.max(
    1,
    Math.round(Number(amountOverrideInr ?? cfg.monthlyPriceInr) || DEFAULT_MONTHLY_PRICE_INR),
  );
  const cleanUser = userEmail
    ? `RX-${userEmail.split('@')[0].replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12)}`
    : undefined;
  return buildGenericUpiUri({
    upiId: cfg.upiId,
    payeeName: cfg.payeeName || 'Report-X',
    amountInr: amount,
    transactionNote: cleanUser,
  });
}
