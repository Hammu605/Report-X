export type SubscriptionPlan = 'trial' | 'pro' | 'unpaid';
export type SubscriptionStatus = 'active' | 'expired' | 'blocked';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface BillingConfig {
  upiId: string;
  payeeName: string;
  monthlyPriceInr: number;
  price90DaysInr: number;
  price365DaysInr: number;
  supportPhone: string;
  instructions: string;
  updatedAt?: string;
}

export interface SubscriptionPlanOption {
  id: '30d' | '90d' | '365d';
  label: string;
  days: number;
  priceInr: number;
}

export interface SubscriptionPaymentRequest {
  utr: string;
  amountInr: number;
  planDays?: number;
  note: string;
  requestedAtIso: string;
  requestStatus: PaymentRequestStatus;
  adminReply?: string;
  reviewedAtIso?: string;
}

export interface SubscriptionRecord {
  uid: string;
  email: string;
  displayName: string;
  labName: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  trialStartedAtMs: number | null;
  trialEndsAtMs: number | null;
  paidUntilMs: number | null;
  deviceHash: string;
  deviceLabel: string;
  appVersion: string;
  updatedAtIso: string;
  paymentRequest?: SubscriptionPaymentRequest | null;
}

export type AccessDenialOrAllowReason =
  | 'admin'
  | 'pro_active'
  | 'trial_active'
  | 'trial_expired'
  | 'pro_expired'
  | 'device_limit'
  | 'blocked'
  | 'unverified';

export interface SubscriptionAccessEvaluation {
  allowed: boolean;
  isAdmin: boolean;
  reason: AccessDenialOrAllowReason;
  daysRemaining: number;
  hoursRemaining: number;
  effectiveExpiryMs: number | null;
}

export interface SubscriptionRuntimeState {
  loading: boolean;
  record: SubscriptionRecord | null;
  billingConfig: BillingConfig;
  access: SubscriptionAccessEvaluation;
  serverNowMs: number | null;
  deviceLimitReached: boolean;
  error: string | null;
}
