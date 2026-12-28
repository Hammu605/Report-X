import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import {
  computeNextPaidUntilMs,
  computeRevertedSubscriptionState,
  DEFAULT_BILLING_CONFIG,
  evaluateSubscriptionAccess,
  formatUtrClean,
  isAdminEmail,
  isValidUpiId,
  isValidUtr,
  MAX_TRIAL_ACCOUNTS_PER_DEVICE,
  TRIAL_DURATION_MS,
} from '../shared/subscriptionHelpers';
import type {
  BillingConfig,
  SubscriptionAccessEvaluation,
  SubscriptionPlan,
  SubscriptionRecord,
  SubscriptionRuntimeState,
  SubscriptionStatus,
} from '../shared/subscriptionTypes';
import { labApi } from './api';
import { getFirebaseServices, type CloudUserInfo } from './firebaseSync';

const CACHE_KEY_PREFIX = 'rx_sub_cache_v1_';
const MONOTONIC_SERVER_MS_KEY = 'rx_monotonic_server_ms_v1';
const SQLITE_FLOOR_KEY = 'sub_monotonic_ms';
const OFFLINE_GRACE_MAX_MS = 24 * 60 * 60 * 1000;

interface CachedSubPayload {
  record: SubscriptionRecord;
  billingConfig: BillingConfig;
  verifiedAtServerMs: number;
  deviceLimitReached: boolean;
}

function readLocalJson<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

async function readMonotonicFloorMs(): Promise<number> {
  const localFloor = readLocalJson<number>(MONOTONIC_SERVER_MS_KEY) ?? 0;
  try {
    const rawSql = await labApi.getSyncState(SQLITE_FLOOR_KEY);
    const sqlFloor = rawSql ? Number(rawSql) || 0 : 0;
    return Math.max(localFloor, sqlFloor);
  } catch {
    return localFloor;
  }
}

async function persistMonotonicFloorMs(serverMs: number): Promise<number> {
  const prev = await readMonotonicFloorMs();
  const next = Math.max(prev, serverMs);
  writeLocalJson(MONOTONIC_SERVER_MS_KEY, next);
  labApi.setSyncState(SQLITE_FLOOR_KEY, String(next)).catch(() => undefined);
  return next;
}

function timestampToMs(val: unknown): number | null {
  if (val == null) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && typeof (val as { seconds?: number }).seconds === 'number') {
    return Number((val as { seconds: number }).seconds) * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function normalizeBillingConfig(raw: Record<string, unknown> | undefined): BillingConfig {
  if (!raw) return { ...DEFAULT_BILLING_CONFIG };
  return {
    upiId: String(raw.upiId ?? '').trim(),
    payeeName:
      String(raw.payeeName ?? DEFAULT_BILLING_CONFIG.payeeName).trim() ||
      DEFAULT_BILLING_CONFIG.payeeName,
    monthlyPriceInr: Math.max(
      1,
      Math.round(Number(raw.monthlyPriceInr ?? DEFAULT_BILLING_CONFIG.monthlyPriceInr) || 350),
    ),
    price90DaysInr: Math.max(
      1,
      Math.round(Number(raw.price90DaysInr ?? DEFAULT_BILLING_CONFIG.price90DaysInr) || 1260),
    ),
    price365DaysInr: Math.max(
      1,
      Math.round(Number(raw.price365DaysInr ?? DEFAULT_BILLING_CONFIG.price365DaysInr) || 4999),
    ),
    supportPhone: String(raw.supportPhone ?? '').trim(),
    instructions: String(raw.instructions ?? DEFAULT_BILLING_CONFIG.instructions).trim(),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

/**
 * Parses Firestore subscription document strictly.
 * Always computes `trialEndsAtMs` from server-written `trialStartedAt` (+ 7 days),
 * never honoring any client-supplied `trialEndsAt` override.
 */
function parseSubscriptionDoc(uid: string, data: Record<string, unknown>): SubscriptionRecord {
  const trialStartedAtMs = timestampToMs(data.trialStartedAt);
  const trialEndsAtMs = trialStartedAtMs != null ? trialStartedAtMs + TRIAL_DURATION_MS : null;

  return {
    uid,
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    labName: String(data.labName ?? ''),
    plan: (data.plan === 'pro' || data.plan === 'trial' || data.plan === 'unpaid'
      ? data.plan
      : 'unpaid') as SubscriptionPlan,
    status: (data.status === 'active' || data.status === 'expired' || data.status === 'blocked'
      ? data.status
      : 'expired') as SubscriptionStatus,
    trialStartedAtMs,
    trialEndsAtMs,
    paidUntilMs: timestampToMs(data.paidUntil),
    deviceHash: String(data.deviceHash ?? ''),
    deviceLabel: String(data.deviceLabel ?? ''),
    appVersion: String(data.appVersion ?? ''),
    updatedAtIso: String(data.updatedAtIso ?? data.updatedAt ?? ''),
    paymentRequest:
      data.paymentRequest && typeof data.paymentRequest === 'object'
        ? (data.paymentRequest as SubscriptionRecord['paymentRequest'])
        : null,
  };
}

/**
 * Fetches trusted UTC server clock via Electron main-process HTTPS HEAD (unaffected by CORS),
 * falling back to CORS-enabled `auth.html` HEAD in browser preview, and persists a monotonic
 * floor across SQLite & localStorage so PC clock rollback cannot extend access.
 */
export async function fetchVerifiedServerNowMs(): Promise<number | null> {
  try {
    const ipcMs = await labApi.getServerTimeMs();
    if (ipcMs && Number.isFinite(ipcMs) && ipcMs > 1_700_000_000_000) {
      await persistMonotonicFloorMs(ipcMs);
      return ipcMs;
    }
  } catch {
    // ignore when running in browser preview without Electron IPC
  }

  try {
    const res = await fetch(`${QR_PORTAL_BASE_URL}/auth?ping=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store',
    });
    const dateHdr = res.headers.get('date');
    if (dateHdr) {
      const serverMs = Date.parse(dateHdr);
      if (!Number.isNaN(serverMs) && serverMs > 1_700_000_000_000) {
        await persistMonotonicFloorMs(serverMs);
        return serverMs;
      }
    }
  } catch {
    // offline or blocked
  }

  return null;
}

type DeviceClaimOutcome = 'granted' | 'device_limit' | 'error';

async function claimDeviceTrialSlot(
  db: Firestore,
  deviceHash: string,
  deviceLabel: string,
  uid: string,
): Promise<DeviceClaimOutcome> {
  if (!/^[a-f0-9]{64}$/.test(deviceHash)) {
    return 'error';
  }
  const ref = doc(db, 'trialDevices', deviceHash);
  try {
    const granted = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, {
          deviceHash,
          trialUids: [uid],
          deviceLabel: deviceLabel.slice(0, 80),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return true;
      }
      const data = snap.data() as { trialUids?: unknown };
      const existing = Array.isArray(data.trialUids) ? data.trialUids.map(String) : [];
      if (existing.includes(uid)) {
        return true;
      }
      if (existing.length >= MAX_TRIAL_ACCOUNTS_PER_DEVICE) {
        return false;
      }
      tx.update(ref, {
        trialUids: [...existing, uid],
        deviceLabel: deviceLabel.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    return granted ? 'granted' : 'device_limit';
  } catch {
    return 'error';
  }
}

function isNetworkUnavailableError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const code = String((err as { code?: string })?.code ?? '').toLowerCase();
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export function createInitialSubscriptionState(
  email?: string | null,
  emailVerified = true,
): SubscriptionRuntimeState {
  const admin = isAdminEmail(email, emailVerified);
  return {
    loading: !admin,
    record: null,
    billingConfig: { ...DEFAULT_BILLING_CONFIG },
    access: {
      allowed: admin,
      isAdmin: admin,
      reason: admin ? 'admin' : 'unverified',
      daysRemaining: admin ? 9999 : 0,
      hoursRemaining: admin ? 9999 * 24 : 0,
      effectiveExpiryMs: null,
    },
    serverNowMs: null,
    deviceLimitReached: false,
    error: null,
  };
}

/**
 * Loads or provisions the user's Google server-time-enforced 7-day trial / Pro subscription state.
 */
export async function ensureAndLoadSubscription(
  user: CloudUserInfo,
  appVersion: string,
): Promise<SubscriptionRuntimeState> {
  const admin = isAdminEmail(user.email, user.emailVerified);
  const { db } = getFirebaseServices();

  let billingConfig: BillingConfig = { ...DEFAULT_BILLING_CONFIG };
  try {
    const cfgSnap = await getDocFromServer(doc(db, 'config', 'billing'));
    if (cfgSnap.exists()) {
      billingConfig = normalizeBillingConfig(cfgSnap.data() as Record<string, unknown>);
    }
  } catch {
    const cached = readLocalJson<CachedSubPayload>(`${CACHE_KEY_PREFIX}${user.uid}`);
    if (cached?.billingConfig) billingConfig = cached.billingConfig;
  }

  let labName = 'Report-X Pathology Lab';
  try {
    const settings = await labApi.getSettings();
    if (settings.labName) labName = settings.labName;
  } catch {
    // ignore if settings unavailable
  }

  const subRef = doc(db, 'subscriptions', user.uid);

  if (admin) {
    try {
      const snap = await getDocFromServer(subRef);
      if (!snap.exists()) {
        const deviceInfo = await labApi
          .getDeviceInfo()
          .catch(() => ({ deviceHash: '0'.repeat(64), deviceLabel: 'Admin-PC' }));
        await setDoc(subRef, {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName.slice(0, 120),
          labName: labName.slice(0, 160),
          plan: 'pro',
          status: 'active',
          trialStartedAt: serverTimestamp(),
          paidUntil: Timestamp.fromMillis(Date.now() + 3650 * 24 * 60 * 60 * 1000),
          deviceHash: deviceInfo.deviceHash || '0'.repeat(64),
          deviceLabel: deviceInfo.deviceLabel.slice(0, 80),
          appVersion: appVersion.slice(0, 32),
          updatedAtIso: new Date().toISOString(),
        });
      }
    } catch {
      // Admin access works offline too
    }

    return {
      loading: false,
      record: null,
      billingConfig,
      access: evaluateSubscriptionAccess(null, user.email, Date.now(), user.emailVerified),
      serverNowMs: Date.now(),
      deviceLimitReached: false,
      error: null,
    };
  }

  let serverNowMs = await fetchVerifiedServerNowMs();

  try {
    let subSnap = await getDocFromServer(subRef);
    let deviceLimitReached = false;

    if (!subSnap.exists()) {
      const deviceInfo = await labApi.getDeviceInfo();
      if (!/^[a-f0-9]{64}$/.test(deviceInfo.deviceHash)) {
        throw new Error('Could not verify PC hardware identity. Please retry.');
      }

      const claimOutcome = await claimDeviceTrialSlot(
        db,
        deviceInfo.deviceHash,
        deviceInfo.deviceLabel,
        user.uid,
      );
      if (claimOutcome === 'error') {
        throw new Error(
          'Unable to verify trial eligibility with server. Please check your internet connection and retry.',
        );
      }
      deviceLimitReached = claimOutcome === 'device_limit';

      await setDoc(subRef, {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName.slice(0, 120),
        labName: labName.slice(0, 160),
        plan: claimOutcome === 'granted' ? 'trial' : 'unpaid',
        status: claimOutcome === 'granted' ? 'active' : 'expired',
        trialStartedAt: claimOutcome === 'granted' ? serverTimestamp() : null,
        paidUntil: null,
        deviceHash: deviceInfo.deviceHash,
        deviceLabel: deviceInfo.deviceLabel.slice(0, 80),
        appVersion: appVersion.slice(0, 32),
        updatedAtIso: new Date().toISOString(),
      });

      subSnap = await getDocFromServer(subRef);
      if (serverNowMs == null) {
        serverNowMs = await fetchVerifiedServerNowMs();
      }
    } else {
      const existingData = subSnap.data() as Record<string, unknown>;
      const deviceInfo = await labApi
        .getDeviceInfo()
        .catch(() => ({ deviceHash: '', deviceLabel: '' }));
      const nextDisplay = user.displayName.slice(0, 120);
      const nextLab = labName.slice(0, 160);
      const nextVer = appVersion.slice(0, 32);
      const nextLabel = (deviceInfo.deviceLabel || String(existingData.deviceLabel ?? '')).slice(0, 80);

      if (
        String(existingData.displayName ?? '') !== nextDisplay ||
        String(existingData.labName ?? '') !== nextLab ||
        String(existingData.appVersion ?? '') !== nextVer ||
        (nextLabel && String(existingData.deviceLabel ?? '') !== nextLabel)
      ) {
        updateDoc(subRef, {
          displayName: nextDisplay,
          labName: nextLab,
          appVersion: nextVer,
          deviceLabel: nextLabel,
          updatedAtIso: new Date().toISOString(),
        }).catch(() => undefined);
      }
    }

    const record = subSnap.exists()
      ? parseSubscriptionDoc(user.uid, subSnap.data() as Record<string, unknown>)
      : null;

    if (serverNowMs == null) {
      throw new Error('Could not verify server time. Please check your internet connection.');
    }

    const access: SubscriptionAccessEvaluation = evaluateSubscriptionAccess(
      record,
      user.email,
      serverNowMs,
      user.emailVerified,
    );

    if (record) {
      writeLocalJson(`${CACHE_KEY_PREFIX}${user.uid}`, {
        record,
        billingConfig,
        verifiedAtServerMs: serverNowMs,
        deviceLimitReached: deviceLimitReached || access.reason === 'device_limit',
      } satisfies CachedSubPayload);
    }

    return {
      loading: false,
      record,
      billingConfig,
      access,
      serverNowMs,
      deviceLimitReached: deviceLimitReached || access.reason === 'device_limit',
      error: null,
    };
  } catch (err) {
    const cached = readLocalJson<CachedSubPayload>(`${CACHE_KEY_PREFIX}${user.uid}`);
    const floorMs = await readMonotonicFloorMs();
    const localNow = Date.now();

    // Grant short offline grace ONLY on network unavailability, ONLY if local clock >= floor
    if (
      isNetworkUnavailableError(err) &&
      cached &&
      localNow >= Math.max(floorMs, cached.verifiedAtServerMs) &&
      localNow - cached.verifiedAtServerMs <= OFFLINE_GRACE_MAX_MS
    ) {
      await persistMonotonicFloorMs(localNow);
      const access = evaluateSubscriptionAccess(
        cached.record,
        user.email,
        localNow,
        user.emailVerified,
      );
      return {
        loading: false,
        record: cached.record,
        billingConfig: cached.billingConfig,
        access,
        serverNowMs: localNow,
        deviceLimitReached: cached.deviceLimitReached,
        error: null,
      };
    }

    const msg =
      err instanceof Error
        ? err.message
        : 'Unable to verify subscription status. Please connect to the internet.';
    return {
      loading: false,
      record: cached?.record ?? null,
      billingConfig: cached?.billingConfig ?? billingConfig,
      access: evaluateSubscriptionAccess(null, user.email, null, user.emailVerified),
      serverNowMs: null,
      deviceLimitReached: cached?.deviceLimitReached ?? false,
      error: msg,
    };
  }
}

export async function submitUpiPaymentRequest(
  uid: string,
  utr: string,
  amountInr: number,
  note: string,
  planDays = 30,
): Promise<void> {
  const cleanUtr = formatUtrClean(utr);
  if (!isValidUtr(cleanUtr)) {
    throw new Error(
      'Please enter a valid 8 to 36 character UPI UTR / Transaction Reference (letters, numbers or hyphens only).',
    );
  }
  const { db } = getFirebaseServices();
  const subRef = doc(db, 'subscriptions', uid);
  const snap = await getDoc(subRef);
  if (!snap.exists()) {
    throw new Error('Account subscription record not initialized yet. Click "Check Approval Status" first.');
  }

  await updateDoc(subRef, {
    paymentRequest: {
      utr: cleanUtr,
      amountInr: Math.max(1, Math.min(1_000_000, Math.round(amountInr || 350))),
      planDays: Math.max(1, Math.min(3650, Math.round(planDays || 30))),
      note: note.trim().slice(0, 140),
      requestedAtIso: new Date().toISOString(),
      requestStatus: 'pending',
    },
    updatedAtIso: new Date().toISOString(),
  });
}

export async function adminListAllSubscriptions(): Promise<SubscriptionRecord[]> {
  const { db } = getFirebaseServices();
  const snap = await getDocs(collection(db, 'subscriptions'));
  const rows = snap.docs.map((d) =>
    parseSubscriptionDoc(d.id, d.data() as Record<string, unknown>),
  );
  return rows.sort((a, b) => {
    const aPend = a.paymentRequest?.requestStatus === 'pending' ? 0 : 1;
    const bPend = b.paymentRequest?.requestStatus === 'pending' ? 0 : 1;
    if (aPend !== bPend) return aPend - bPend;
    return b.updatedAtIso.localeCompare(a.updatedAtIso);
  });
}

export async function adminSaveBillingConfig(cfg: BillingConfig): Promise<BillingConfig> {
  const trimmedUpi = cfg.upiId.trim();
  if (trimmedUpi && !isValidUpiId(trimmedUpi)) {
    throw new Error('Invalid UPI ID format. Use standard VPA like name@okaxis or 9876543210@ybl.');
  }
  const parsedPrice = Number(cfg.monthlyPriceInr);
  const parsed90 = Number(cfg.price90DaysInr);
  const parsed365 = Number(cfg.price365DaysInr);
  if (
    !Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 100_000 ||
    !Number.isFinite(parsed90) || parsed90 < 1 || parsed90 > 200_000 ||
    !Number.isFinite(parsed365) || parsed365 < 1 || parsed365 > 500_000
  ) {
    throw new Error('Plan prices must be positive valid numbers.');
  }

  const { db } = getFirebaseServices();
  const payload: BillingConfig = {
    upiId: trimmedUpi,
    payeeName: cfg.payeeName.trim() || DEFAULT_BILLING_CONFIG.payeeName,
    monthlyPriceInr: Math.round(parsedPrice),
    price90DaysInr: Math.round(parsed90),
    price365DaysInr: Math.round(parsed365),
    supportPhone: cfg.supportPhone.trim(),
    instructions: cfg.instructions.trim() || DEFAULT_BILLING_CONFIG.instructions,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'config', 'billing'), payload, { merge: true });
  await setDoc(
    doc(db, 'config', 'publicPricing'),
    {
      monthlyPriceInr: payload.monthlyPriceInr,
      price90DaysInr: payload.price90DaysInr,
      price365DaysInr: payload.price365DaysInr,
      supportPhone: payload.supportPhone,
      updatedAt: payload.updatedAt,
    },
    { merge: true },
  );
  return payload;
}

export async function adminApproveSubscriptionDays(
  targetUid: string,
  durationDays: number,
  adminReply = 'Approved',
  mode: 'set' | 'extend' = 'set',
): Promise<void> {
  if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
    throw new Error('Duration must be between 1 and 3650 days.');
  }
  const { db } = getFirebaseServices();
  const serverNowMs = (await fetchVerifiedServerNowMs()) ?? Date.now();
  const subRef = doc(db, 'subscriptions', targetUid);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists()) {
      throw new Error('Subscription document no longer exists.');
    }
    const cur = parseSubscriptionDoc(targetUid, snap.data() as Record<string, unknown>);
    const nextPaidUntilMs = computeNextPaidUntilMs(serverNowMs, cur.paidUntilMs, durationDays, mode);

    const patch: Record<string, unknown> = {
      plan: 'pro',
      status: 'active',
      paidUntil: Timestamp.fromMillis(nextPaidUntilMs),
      updatedAtIso: new Date(serverNowMs).toISOString(),
    };

    if (cur.paymentRequest) {
      patch.paymentRequest = {
        ...cur.paymentRequest,
        requestStatus: 'approved',
        adminReply,
        reviewedAtIso: new Date(serverNowMs).toISOString(),
      };
    }
    tx.update(subRef, patch);
  });
}

/**
 * Reverts an accidental Pro approval back to the user's original 7-day trial window
 * (or expired status if their trial has already ended). Keeps `trialStartedAt` untouched.
 */
export async function adminRevertToTrialOrUnpaid(targetUid: string): Promise<'trial_active' | 'expired'> {
  const { db } = getFirebaseServices();
  const serverNowMs = (await fetchVerifiedServerNowMs()) ?? Date.now();
  const subRef = doc(db, 'subscriptions', targetUid);
  let outcome: 'trial_active' | 'expired' = 'expired';

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists()) {
      throw new Error('Subscription document no longer exists.');
    }
    const cur = parseSubscriptionDoc(targetUid, snap.data() as Record<string, unknown>);
    const reverted = computeRevertedSubscriptionState(cur, serverNowMs);
    outcome = reverted.plan === 'trial' && reverted.status === 'active' ? 'trial_active' : 'expired';

    const patch: Record<string, unknown> = {
      plan: reverted.plan,
      status: reverted.status,
      paidUntil: null,
      updatedAtIso: new Date(serverNowMs).toISOString(),
    };

    if (cur.paymentRequest?.requestStatus === 'approved') {
      patch.paymentRequest = {
        ...cur.paymentRequest,
        requestStatus: 'pending',
        adminReply: 'Reverted by Admin',
        reviewedAtIso: new Date(serverNowMs).toISOString(),
      };
    }
    tx.update(subRef, patch);
  });
  return outcome;
}

/** Restores an exact subscription snapshot (plan, status, paidUntil, paymentRequest) for 1-click Undo. */
export async function adminRestoreSubscriptionSnapshot(snapshot: SubscriptionRecord): Promise<void> {
  const { db } = getFirebaseServices();
  const patch: Record<string, unknown> = {
    plan: snapshot.plan,
    status: snapshot.status,
    paidUntil: snapshot.paidUntilMs != null ? Timestamp.fromMillis(snapshot.paidUntilMs) : null,
    updatedAtIso: new Date().toISOString(),
  };
  if (snapshot.paymentRequest !== undefined) {
    patch.paymentRequest = snapshot.paymentRequest;
  }
  await updateDoc(doc(db, 'subscriptions', snapshot.uid), patch);
}

export async function adminRejectPaymentRequest(
  targetUid: string,
  adminReply: string,
): Promise<void> {
  const { db } = getFirebaseServices();
  const serverNowMs = (await fetchVerifiedServerNowMs()) ?? Date.now();
  const subRef = doc(db, 'subscriptions', targetUid);

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists()) {
      throw new Error('Subscription document not found.');
    }
    const cur = parseSubscriptionDoc(targetUid, snap.data() as Record<string, unknown>);
    if (!cur.paymentRequest) {
      throw new Error('No UTR payment request found to reject.');
    }
    tx.update(subRef, {
      paymentRequest: {
        ...cur.paymentRequest,
        requestStatus: 'rejected',
        adminReply: adminReply.trim() || 'UTR could not be matched. Please verify and submit again.',
        reviewedAtIso: new Date(serverNowMs).toISOString(),
      },
      updatedAtIso: new Date(serverNowMs).toISOString(),
    });
  });
}

export async function adminSetSubscriptionStatus(
  targetUid: string,
  nextStatus: SubscriptionStatus,
): Promise<void> {
  const { db } = getFirebaseServices();
  await updateDoc(doc(db, 'subscriptions', targetUid), {
    status: nextStatus,
    updatedAtIso: new Date().toISOString(),
  });
}
