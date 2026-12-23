import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getDeviceInfo, hashMachineIdentifier } from '../electron/machineId';
import { renderQrSvg } from '../src/shared/codes';
import {
  ADMIN_EMAIL,
  buildUpiPaymentUri,
  computeNextPaidUntilMs,
  computeRevertedSubscriptionState,
  DEFAULT_BILLING_CONFIG,
  evaluateSubscriptionAccess,
  formatUtrClean,
  getBillingPlanOptions,
  isAdminEmail,
  isValidUpiId,
  isValidUtr,
  MAX_TRIAL_ACCOUNTS_PER_DEVICE,
  TRIAL_DURATION_MS,
} from '../src/shared/subscriptionHelpers';
import type { SubscriptionRecord } from '../src/shared/subscriptionTypes';

function baseRecord(overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  const start = 1_750_000_000_000;
  return {
    uid: 'user-123456',
    email: 'labuser@gmail.com',
    displayName: 'Lab User',
    labName: 'City Lab',
    plan: 'trial',
    status: 'active',
    trialStartedAtMs: start,
    trialEndsAtMs: start + TRIAL_DURATION_MS,
    paidUntilMs: null,
    deviceHash: 'a'.repeat(64),
    deviceLabel: 'LAB-PC-1',
    appVersion: '1.7.0',
    updatedAtIso: new Date(start).toISOString(),
    paymentRequest: null,
    ...overrides,
  };
}

describe('v1.7 Option B: 7-Day Server-Enforced Trial, Max 2 IDs/PC, Direct UPI QR & Admin Billing', () => {
  it('recognizes only harman56605@gmail.com as Admin and never trusts mutable record email', () => {
    expect(ADMIN_EMAIL).toBe('harman56605@gmail.com');
    expect(MAX_TRIAL_ACCOUNTS_PER_DEVICE).toBe(2);
    expect(isAdminEmail('harman56605@gmail.com', true)).toBe(true);
    expect(isAdminEmail('HARMAN56605@GMAIL.COM ', true)).toBe(true);
    expect(isAdminEmail('harman56605@gmail.com', false)).toBe(false);
    expect(isAdminEmail('someone@gmail.com', true)).toBe(false);

    const adminEval = evaluateSubscriptionAccess(null, 'harman56605@gmail.com', null, true);
    expect(adminEval.allowed).toBe(true);
    expect(adminEval.isAdmin).toBe(true);
    expect(adminEval.reason).toBe('admin');

    // Spoofed record.email must NEVER grant admin to a non-admin authEmail
    const spoofed = evaluateSubscriptionAccess(
      baseRecord({ email: 'harman56605@gmail.com', plan: 'unpaid', status: 'expired', trialEndsAtMs: null }),
      'attacker@gmail.com',
      1_750_000_000_000,
      true,
    );
    expect(spoofed.isAdmin).toBe(false);
    expect(spoofed.allowed).toBe(false);
  });

  it('enforces 7-day trial, blocks after Day 7, unlocks on Pro paidUntil, and locks 3rd PC account', () => {
    const start = 1_750_000_000_000;
    const trialRec = baseRecord({ trialStartedAtMs: start, trialEndsAtMs: start + TRIAL_DURATION_MS });

    // Day 3 -> active
    const day3 = evaluateSubscriptionAccess(trialRec, trialRec.email, start + 3 * 86_400_000);
    expect(day3.allowed).toBe(true);
    expect(day3.reason).toBe('trial_active');
    expect(day3.daysRemaining).toBe(4);

    // Day 8 -> expired
    const day8 = evaluateSubscriptionAccess(trialRec, trialRec.email, start + 7 * 86_400_000 + 1000);
    expect(day8.allowed).toBe(false);
    expect(day8.reason).toBe('trial_expired');

    // Paid Pro -> unlocked for 30 days
    const proRec = baseRecord({
      plan: 'pro',
      paidUntilMs: start + 37 * 86_400_000,
    });
    const activePro = evaluateSubscriptionAccess(proRec, proRec.email, start + 10 * 86_400_000);
    expect(activePro.allowed).toBe(true);
    expect(activePro.reason).toBe('pro_active');
    expect(activePro.daysRemaining).toBe(27);

    // Expired Pro
    const expiredPro = evaluateSubscriptionAccess(proRec, proRec.email, start + 40 * 86_400_000);
    expect(expiredPro.allowed).toBe(false);
    expect(expiredPro.reason).toBe('pro_expired');

    // 3rd Gmail on same PC -> device_limit immediate lock
    const thirdAcct = baseRecord({
      plan: 'unpaid',
      status: 'expired',
      trialStartedAtMs: null,
      trialEndsAtMs: null,
    });
    const devLimit = evaluateSubscriptionAccess(thirdAcct, thirdAcct.email, start);
    expect(devLimit.allowed).toBe(false);
    expect(devLimit.reason).toBe('device_limit');

    // Blocked account overrides active dates
    const blocked = evaluateSubscriptionAccess(
      baseRecord({ status: 'blocked', paidUntilMs: start + 100 * 86_400_000 }),
      'user@gmail.com',
      start,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('blocked');

    // Missing server clock denies regular access
    expect(evaluateSubscriptionAccess(trialRec, trialRec.email, null).allowed).toBe(false);
  });

  it('builds NPCI UPI payment URIs within Version 4-L 78-byte QR limit and generates clean SVG', () => {
    expect(buildUpiPaymentUri(DEFAULT_BILLING_CONFIG, 'test@gmail.com')).toBeNull();

    const uri = buildUpiPaymentUri(
      {
        ...DEFAULT_BILLING_CONFIG,
        upiId: 'harman56605@okicici',
        payeeName: 'Very Long Diagnostic Lab Software Subscription Pvt Ltd',
        monthlyPriceInr: 350,
      },
      'verylongcustomeremailaddress123@gmail.com',
    );
    expect(uri).toBeTruthy();
    expect(uri).toContain('pa=harman56605%40okicici');
    expect(uri).toContain('am=350');
    expect(new TextEncoder().encode(uri!).length).toBeLessThanOrEqual(78);

    const svg = renderQrSvg(uri!, 168);
    expect(svg).toContain('<svg');
    expect(formatUtrClean(' 4356 1298 7654 ')).toBe('435612987654');
    expect(isValidUtr('435612987654')).toBe(true);
    expect(isValidUtr('bad!utr')).toBe(false);
    expect(isValidUpiId('harman@okaxis&am=1')).toBe(false);

    // Oversized or malformed VPAs must safely return null instead of overflowing 78-byte QR
    expect(
      buildUpiPaymentUri({ ...DEFAULT_BILLING_CONFIG, upiId: 'a'.repeat(55) + '@okaxis' }, 'u@gmail.com'),
    ).toBeNull();
    expect(
      buildUpiPaymentUri({ ...DEFAULT_BILLING_CONFIG, upiId: 'bad@bank&am=1' }, 'u@gmail.com'),
    ).toBeNull();

    // Multi-plan pricing: 1 Month (₹350), 90 Days (₹1260), 1 Year (₹4999)
    const plans = getBillingPlanOptions(DEFAULT_BILLING_CONFIG);
    expect(plans.map((p) => [p.days, p.priceInr])).toEqual([
      [30, 350],
      [90, 1260],
      [365, 4999],
    ]);
    const uri90 = buildUpiPaymentUri(
      { ...DEFAULT_BILLING_CONFIG, upiId: 'harman56605@okicici' },
      'user@gmail.com',
      1260,
    );
    const uri365 = buildUpiPaymentUri(
      { ...DEFAULT_BILLING_CONFIG, upiId: 'harman56605@okicici' },
      'user@gmail.com',
      4999,
    );
    expect(uri90).toContain('am=1260');
    expect(uri365).toContain('am=4999');
  });

  it('generates deterministic 64-hex SHA-256 device fingerprint and locks rules in firestore.rules', async () => {
    const h1 = hashMachineIdentifier('machine-guid-abc');
    const h2 = hashMachineIdentifier('machine-guid-abc');
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{64}$/);

    const dev = await getDeviceInfo();
    expect(dev.deviceHash).toMatch(/^[a-f0-9]{64}$/);
    expect(dev.deviceLabel.length).toBeGreaterThan(0);

    const rulesPath = path.resolve(__dirname, '../firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');
    expect(rules).toContain('harman56605@gmail.com');
    expect(rules).toContain('resource.data.trialUids.size() < 2');
    expect(rules).toContain('duration.value(7, \'d\')');
    expect(rules).toContain('trialStartedAt == request.time');
    expect(rules).toContain('canAccessLabCloud');
    expect(rules).toContain('isValidPaymentRequest');
    expect(rules).toContain('request.resource.data.email == resource.data.email');
    expect(rules).toContain('status == \'active\'');
  });

  it('prevents double-tap 60-day stacking in set mode and cleanly reverts accidental Pro grants back to Trial or Expired', () => {
    const now = 1_750_000_000_000;
    const dayMs = 24 * 60 * 60 * 1000;

    // 1) Double-tapping "30d" (set mode) keeps exact 30 days, NOT 60 days
    const firstTap = computeNextPaidUntilMs(now, null, 30, 'set');
    expect(firstTap).toBe(now + 30 * dayMs);
    const accidentalSecondTap = computeNextPaidUntilMs(now + 5000, firstTap, 30, 'set');
    expect(Math.round((accidentalSecondTap - (now + 5000)) / dayMs)).toBe(30);

    // 2) Intentional "+30d Add" (extend mode) extends remaining Pro validity
    const extended = computeNextPaidUntilMs(now + 5000, firstTap, 30, 'extend');
    expect(extended).toBe(firstTap + 30 * dayMs);

    // 3) Revert accidental Pro grant while still within 7-day trial -> goes back to active Trial
    const withinTrial = computeRevertedSubscriptionState({ trialStartedAtMs: now - 2 * dayMs }, now);
    expect(withinTrial).toEqual({ plan: 'trial', status: 'active', paidUntilMs: null });

    // 4) Revert accidental Pro grant after 7-day trial elapsed -> goes back to expired Trial (never resets free days!)
    const afterTrial = computeRevertedSubscriptionState({ trialStartedAtMs: now - 10 * dayMs }, now);
    expect(afterTrial).toEqual({ plan: 'trial', status: 'expired', paidUntilMs: null });

    // 5) Revert accidental Pro grant for 3rd account with no trial -> goes back to unpaid/expired
    const noTrial = computeRevertedSubscriptionState({ trialStartedAtMs: null }, now);
    expect(noTrial).toEqual({ plan: 'unpaid', status: 'expired', paidUntilMs: null });
  });
});
