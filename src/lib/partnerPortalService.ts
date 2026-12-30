import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { AUTH_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { isRefererRecoveryExpired, resolvePartnerLinePrice } from '../shared/partnerPricing';
import {
  renderDesignedInvoiceFooterHtml,
  renderDesignedInvoiceHeaderHtml,
  renderDesignedSignatureHtml,
  resolveDesignedInvoiceMargins,
} from '../shared/templates/reportTemplate';
import type {
  DesignedInvoiceAssets,
  LabSettings,
  PartnerBookingRecord,
  Referer,
  TestGroup,
  TestPackage,
  VisitDetail,
} from '../shared/types';

/** Builds compact, reusable Invoice (Designed) header/footer/signature/margin assets for Partner Portal & QR viewer. */
export function buildDesignedInvoiceAssets(settings: LabSettings, maxBytes = 180_000): DesignedInvoiceAssets {
  const designedMargins = resolveDesignedInvoiceMargins(settings);
  let designedHeaderHtml = renderDesignedInvoiceHeaderHtml(settings);
  const designedFooterHtml = renderDesignedInvoiceFooterHtml(settings, 'Page 1 of 1');
  let designedSignatureHtml = renderDesignedSignatureHtml(settings);
  if (designedHeaderHtml.length + designedFooterHtml.length + designedSignatureHtml.length > maxBytes) {
    // Drop inline large images safely while keeping full typography & bottom lines intact
    const lightSettings: LabSettings = { ...settings, logoDataUrl: '', bannerDataUrl: '', signatureDataUrl: '', techSignatureDataUrl: '' };
    designedHeaderHtml = renderDesignedInvoiceHeaderHtml(lightSettings);
    designedSignatureHtml = renderDesignedSignatureHtml(lightSettings);
  }
  return {
    designedHeaderHtml,
    designedFooterHtml,
    designedSignatureHtml,
    designedMargins,
  };
}
import { labApi } from './api';
import { getFirebaseServices } from './firebaseSync';
import { stripUndefinedDeep } from './globalCatalogueService';

export interface PartnerCatalogGroupItem {
  id: string;
  code: string;
  name: string;
  category: string;
  sampleType: string;
  mrp: number;
  partnerPrice: number;
  effectivePrice: number;
}

export interface PartnerCatalogPackageItem {
  id: string;
  code: string;
  name: string;
  description: string;
  mrp: number;
  partnerPrice: number;
  effectivePrice: number;
  groupIds: string[];
}

export interface PartnerAccountDoc {
  partnerCode: string;
  labUid: string;
  labName: string;
  labTagline?: string;
  labLogoDataUrl?: string;
  labPhone?: string;
  labAddress?: string;
  refererId: string;
  partnerName: string;
  refererType: string;
  email: string;
  emailLower?: string;
  phone: string;
  showNameInReport: boolean;
  partnerPriceEnabled: boolean;
  partnerDiscountPercent: number;
  partnerBookingEnabled: boolean;
  partnerLoginEnabled: boolean;
  letterheadEnabled: boolean;
  letterheadDataUrl: string;
  letterheadFiles?: Array<{
    id: string;
    name: string;
    dataUrl: string;
    topMarginMm?: number;
    bottomMarginMm?: number;
    leftMarginMm?: number;
    rightMarginMm?: number;
  }>;
  letterheadHeaderCm: number;
  letterheadFooterCm: number;
  accessCodeHash?: string;
  passwordHash?: string;
  catalogGroups: PartnerCatalogGroupItem[];
  catalogPackages: PartnerCatalogPackageItem[];
  updatedAtIso: string;
}

export function derivePartnerCode(labUid: string, refererId: string): string {
  const cleanUid = (labUid || 'LOCAL').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 5) || 'RX';
  const cleanRef = (refererId || 'REF').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-6) || 'PARTNER';
  return `RXP-${cleanUid}-${cleanRef}`;
}

export function getPartnerPortalUrl(partnerCode: string): string {
  return `${AUTH_PORTAL_BASE_URL}/partner?code=${encodeURIComponent(partnerCode)}`;
}

export async function derivePartnerEmailKey(email: string): Promise<string> {
  return sha256Hex(email.trim().toLowerCase());
}

export async function sha256Hex(raw: string): Promise<string> {
  const data = new TextEncoder().encode(raw);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

export async function syncRefererPartnerPortalProfile(
  referer: Referer,
  options?: {
    passcode?: string;
    previousEmail?: string;
    settings?: LabSettings;
    groups?: TestGroup[];
    packages?: TestPackage[];
  },
): Promise<{ synced: boolean; partnerCode?: string; reason?: string }> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) {
    return { synced: false, reason: 'Sign in with Google to publish Partner Portal credentials online.' };
  }

  const labUid = services.auth.currentUser.uid;
  const partnerCode = derivePartnerCode(labUid, referer.id);
  const [settings, groups, packages] = await Promise.all([
    options?.settings ? Promise.resolve(options.settings) : labApi.getSettings(),
    options?.groups ? Promise.resolve(options.groups) : labApi.listTestGroups(),
    options?.packages ? Promise.resolve(options.packages) : labApi.listPackages(),
  ]);

  const discountPct = Number(referer.partnerDiscountPercent ?? 0);
  const priceOn = Boolean(referer.partnerPriceEnabled);

  const catalogGroups: PartnerCatalogGroupItem[] = groups
    .filter((g) => g.active && !g.deletedAt)
    .map((g) => {
      const resolved = resolvePartnerLinePrice(g.mrp, g.partnerPrice, priceOn, discountPct);
      return {
        id: g.id,
        code: g.code,
        name: g.name,
        category: g.category || 'GENERAL',
        sampleType: g.sampleType || 'Serum',
        mrp: g.mrp,
        partnerPrice: g.partnerPrice,
        effectivePrice: resolved.unitPrice,
      };
    });

  const catalogPackages: PartnerCatalogPackageItem[] = packages
    .filter((p) => p.active && !p.deletedAt)
    .map((p) => {
      const resolved = resolvePartnerLinePrice(p.mrp, p.partnerPrice, priceOn, discountPct);
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description || '',
        mrp: p.mrp,
        partnerPrice: p.partnerPrice,
        effectivePrice: resolved.unitPrice,
        groupIds: p.groupIds,
      };
    });

  const cleanPass = options?.passcode?.trim() ?? '';
  const emailLower = (referer.email ?? '').trim().toLowerCase();
  const prevEmailLower = (options?.previousEmail ?? '').trim().toLowerCase();
  const passcodeHash =
    cleanPass.length >= 4 ? await sha256Hex(`${partnerCode}:${cleanPass}`) : undefined;
  const emailPasswordHash =
    cleanPass.length >= 4 && emailLower ? await sha256Hex(`${emailLower}:${cleanPass}`) : undefined;

  let syncedLetterheadFiles: Array<{
    id: string;
    name: string;
    dataUrl: string;
    topMarginMm: number;
    bottomMarginMm: number;
    leftMarginMm: number;
    rightMarginMm: number;
  }> = [];
  const defaultTopMm = Math.round(Number(referer.letterheadHeaderCm ?? 3.5) * 10);
  const defaultBotMm = Math.round(Number(referer.letterheadFooterCm ?? 2.0) * 10);
  if (referer.letterheadEnabled && referer.letterheadFilesJson) {
    try {
      const parsed = JSON.parse(referer.letterheadFilesJson) as Array<{
        id?: string;
        name?: string;
        mimeType?: string;
        dataUrl?: string;
        topMarginMm?: number;
        bottomMarginMm?: number;
        leftMarginMm?: number;
        rightMarginMm?: number;
      }>;
      if (Array.isArray(parsed)) {
        let runningBytes = 0;
        for (const item of parsed) {
          const url = String(item?.dataUrl ?? '');
          if (!url.startsWith('data:image/')) continue;
          if (runningBytes + url.length > 720_000) break;
          runningBytes += url.length;
          syncedLetterheadFiles.push({
            id: String(item?.id ?? syncedLetterheadFiles.length),
            name: String(item?.name ?? `Template ${syncedLetterheadFiles.length + 1}`),
            dataUrl: url,
            topMarginMm: Number.isFinite(Number(item?.topMarginMm)) ? Number(item.topMarginMm) : defaultTopMm,
            bottomMarginMm: Number.isFinite(Number(item?.bottomMarginMm)) ? Number(item.bottomMarginMm) : defaultBotMm,
            leftMarginMm: Number.isFinite(Number(item?.leftMarginMm)) ? Number(item.leftMarginMm) : 8,
            rightMarginMm: Number.isFinite(Number(item?.rightMarginMm)) ? Number(item.rightMarginMm) : 8,
          });
        }
      }
    } catch {
      syncedLetterheadFiles = [];
    }
  }

  const designedAssets = buildDesignedInvoiceAssets(settings, 140_000);
  const docPayload: Record<string, unknown> = stripUndefinedDeep({
    partnerCode,
    labUid,
    labName: settings.labName,
    labTagline: settings.tagline ?? '',
    labLogoDataUrl: settings.logoDataUrl ?? '',
    labPhone: settings.phones ?? '',
    labAddress: settings.address ?? '',
    ...designedAssets,
    refererId: referer.id,
    partnerName: referer.name,
    refererType: referer.refererType ?? 'Doctor',
    email: referer.email ?? '',
    emailLower,
    phone: referer.phone ?? '',
    showNameInReport: referer.showNameInReport !== false,
    partnerPriceEnabled: priceOn,
    partnerDiscountPercent: discountPct,
    partnerBookingEnabled: Boolean(referer.partnerBookingEnabled),
    partnerLoginEnabled: Boolean(referer.partnerLoginEnabled),
    recoveryDeletedAt: '',
    letterheadEnabled: Boolean(referer.letterheadEnabled),
    letterheadDataUrl: referer.letterheadEnabled ? referer.letterheadDataUrl ?? '' : '',
    letterheadFiles: referer.letterheadEnabled ? syncedLetterheadFiles : [],
    letterheadHeaderCm: Number(referer.letterheadHeaderCm ?? 3.5),
    letterheadFooterCm: Number(referer.letterheadFooterCm ?? 2.0),
    catalogGroups,
    catalogPackages,
    updatedAtIso: new Date().toISOString(),
  });
  if (passcodeHash) {
    docPayload.accessCodeHash = passcodeHash;
  }
  if (emailPasswordHash) {
    docPayload.passwordHash = emailPasswordHash;
  }

  await setDoc(doc(services.db, 'partnerAccounts', partnerCode), docPayload, { merge: true });

  if (prevEmailLower && prevEmailLower !== emailLower) {
    const oldKey = await derivePartnerEmailKey(prevEmailLower);
    await deleteDoc(doc(services.db, 'partnerLoginIndex', oldKey)).catch(() => undefined);
  }

  if (emailLower) {
    const emailKey = await derivePartnerEmailKey(emailLower);
    const indexPayload: Record<string, unknown> = {
      emailLower,
      partnerCode,
      labUid,
      partnerLoginEnabled: Boolean(referer.partnerLoginEnabled),
      recoveryDeletedAt: '',
      updatedAtIso: new Date().toISOString(),
    };
    if (emailPasswordHash) {
      indexPayload.passwordHash = emailPasswordHash;
    }
    await setDoc(doc(services.db, 'partnerLoginIndex', emailKey), indexPayload, { merge: true });
  }
  return { synced: true, partnerCode };
}

/**
 * Immediately blocks Partner Portal login & online bookings when a partner is moved
 * to the 7-day Recovery Bin, while preserving their hashes, pricing & templates so
 * restoring within 7 days brings everything back online seamlessly.
 */
export async function suspendRefererInPortal(
  referer: Referer,
  explicitLabUid?: string,
): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return;
  const labUid = explicitLabUid || services.auth.currentUser.uid;
  const partnerCode = derivePartnerCode(labUid, referer.id);
  const nowIso = new Date().toISOString();
  const recoveryDeletedAt = referer.deletedAt || nowIso;

  const emailsToSuspend = new Set<string>();
  const localEmail = (referer.email ?? '').trim().toLowerCase();
  if (localEmail) emailsToSuspend.add(localEmail);

  const suspendPatch = {
    partnerLoginEnabled: false,
    partnerBookingEnabled: false,
    recoveryDeletedAt,
    updatedAtIso: nowIso,
  };

  await updateDoc(doc(services.db, 'partnerAccounts', partnerCode), suspendPatch).catch(() => undefined);

  try {
    const qAcc = query(collection(services.db, 'partnerAccounts'), where('labUid', '==', labUid));
    const snap = await getDocs(qAcc);
    for (const d of snap.docs) {
      const data = d.data() as { refererId?: string; emailLower?: string; email?: string };
      if (d.id !== partnerCode && data.refererId !== referer.id) continue;
      const remoteEmail = String(data.emailLower || data.email || '').trim().toLowerCase();
      if (remoteEmail) emailsToSuspend.add(remoteEmail);
      await updateDoc(d.ref, suspendPatch).catch(() => undefined);
    }
  } catch {
    // Continue suspending index docs directly
  }

  try {
    const qIdx = query(collection(services.db, 'partnerLoginIndex'), where('labUid', '==', labUid));
    const idxSnap = await getDocs(qIdx);
    for (const d of idxSnap.docs) {
      const data = d.data() as { partnerCode?: string };
      if (data.partnerCode !== partnerCode) continue;
      await updateDoc(d.ref, {
        partnerLoginEnabled: false,
        recoveryDeletedAt,
        updatedAtIso: nowIso,
      }).catch(() => undefined);
    }
  } catch {
    // Fallback to direct email hash updates
  }

  for (const em of emailsToSuspend) {
    const emailKey = await derivePartnerEmailKey(em);
    if (emailKey) {
      await setDoc(
        doc(services.db, 'partnerLoginIndex', emailKey),
        {
          emailLower: em,
          partnerCode,
          labUid,
          partnerLoginEnabled: false,
          recoveryDeletedAt,
          updatedAtIso: nowIso,
        },
        { merge: true },
      ).catch(() => undefined);
    }
  }
}

export async function deleteRefererPartnerPortalProfile(
  referer: Referer,
  explicitLabUid?: string,
  deleteRefererMirrorDoc = true,
): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return;
  const labUid = explicitLabUid || services.auth.currentUser.uid;
  const partnerCode = derivePartnerCode(labUid, referer.id);

  const emailsToPurge = new Set<string>();
  const localEmail = (referer.email ?? '').trim().toLowerCase();
  if (localEmail) emailsToPurge.add(localEmail);

  await deleteDoc(doc(services.db, 'partnerAccounts', partnerCode)).catch(() => undefined);

  // Use single-field labUid query (no composite index required) + in-memory match
  try {
    const qAcc = query(collection(services.db, 'partnerAccounts'), where('labUid', '==', labUid));
    const snap = await getDocs(qAcc);
    for (const d of snap.docs) {
      const data = d.data() as { refererId?: string; emailLower?: string; email?: string };
      if (d.id !== partnerCode && data.refererId !== referer.id) continue;
      const remoteEmail = String(data.emailLower || data.email || '').trim().toLowerCase();
      if (remoteEmail) emailsToPurge.add(remoteEmail);
      await deleteDoc(d.ref).catch(() => undefined);
    }
  } catch {
    // Ignore query failure and continue purging known email hash
  }

  try {
    const qIdx = query(collection(services.db, 'partnerLoginIndex'), where('labUid', '==', labUid));
    const idxSnap = await getDocs(qIdx);
    for (const d of idxSnap.docs) {
      const data = d.data() as { partnerCode?: string };
      if (data.partnerCode !== partnerCode) continue;
      await deleteDoc(d.ref).catch(() => undefined);
    }
  } catch {
    // Ignore index query failure and purge direct email hash below
  }

  for (const em of emailsToPurge) {
    const emailKey = await derivePartnerEmailKey(em);
    if (emailKey) {
      await deleteDoc(doc(services.db, 'partnerLoginIndex', emailKey)).catch(() => undefined);
    }
  }

  if (deleteRefererMirrorDoc) {
    await deleteDoc(doc(services.db, 'users', labUid, 'referers', referer.id)).catch(() => undefined);
  }
}

export async function reconcileDeletedReferersInPortal(
  referers: Referer[],
  explicitLabUid?: string,
): Promise<void> {
  const deletedOrDisabled = referers.filter(
    (r) => Boolean(r.deletedAt) || !r.partnerLoginEnabled,
  );
  for (const ref of deletedOrDisabled) {
    if (ref.deletedAt && isRefererRecoveryExpired(ref.deletedAt)) {
      await deleteRefererPartnerPortalProfile(ref, explicitLabUid, true);
    } else if (ref.deletedAt) {
      await suspendRefererInPortal(ref, explicitLabUid);
    } else if (!ref.partnerLoginEnabled && !ref.partnerBookingEnabled && !ref.letterheadEnabled) {
      await suspendRefererInPortal(ref, explicitLabUid);
    } else if (!ref.partnerLoginEnabled) {
      await syncRefererPartnerPortalProfile(ref).catch(() => undefined);
    }
  }
}

export async function syncAllActivePartnerPortals(settings?: LabSettings): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return;
  const [referers, activeSettings, groups, packages] = await Promise.all([
    labApi.listReferers(),
    settings ? Promise.resolve(settings) : labApi.getSettings(),
    labApi.listTestGroups(),
    labApi.listPackages(),
  ]);
  const active = referers.filter(
    (r) => !r.deletedAt && (r.partnerLoginEnabled || r.partnerBookingEnabled || r.letterheadEnabled),
  );
  await Promise.all(
    active.map((ref) =>
      syncRefererPartnerPortalProfile(ref, {
        settings: activeSettings,
        groups,
        packages,
      }).catch(() => undefined),
    ),
  );
}

function sortBookingsDesc(list: PartnerBookingRecord[]): PartnerBookingRecord[] {
  return [...list].sort((a, b) => String(b.createdAtIso ?? '').localeCompare(String(a.createdAtIso ?? '')));
}

export async function listLabPartnerBookings(): Promise<PartnerBookingRecord[]> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return [];
  const labUid = services.auth.currentUser.uid;
  const q = query(collection(services.db, 'partnerBookings'), where('labUid', '==', labUid));
  const snap = await getDocs(q);
  return sortBookingsDesc(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerBookingRecord, 'id'>) })),
  );
}

export function subscribeLabPartnerBookings(
  onUpdate: (bookings: PartnerBookingRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) {
    onUpdate([]);
    return () => undefined;
  }
  const labUid = services.auth.currentUser.uid;
  const q = query(collection(services.db, 'partnerBookings'), where('labUid', '==', labUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PartnerBookingRecord, 'id'>),
      }));
      onUpdate(sortBookingsDesc(list));
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error('Partner bookings stream error'));
    },
  );
}

export async function updatePartnerBookingStatus(
  bookingId: string,
  patch: Partial<PartnerBookingRecord>,
): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) {
    throw new Error('Sign in with Google to update partner bookings.');
  }
  await updateDoc(
    doc(services.db, 'partnerBookings', bookingId),
    stripUndefinedDeep({
      ...patch,
      updatedAtIso: new Date().toISOString(),
    }),
  );
}

/**
 * Pure payload builder for direct lab-registered visits synced to a Partner's portal.
 * Returns null if the visit has no non-SELF referer.
 */
export function buildDirectVisitPartnerBookingPayload(
  detail: VisitDetail,
  labUid: string,
  settings: Pick<LabSettings, 'labName'>,
): PartnerBookingRecord | null {
  const refererId = (detail.refererId ?? '').trim();
  const refererName = (detail.refererName ?? '').trim();
  if (!refererId || !refererName || refererName.toUpperCase() === 'SELF') {
    return null;
  }
  const partnerCode = derivePartnerCode(labUid, refererId);
  const nowIso = new Date().toISOString();
  return {
    id: `visit_${detail.id}`,
    bookingCode: detail.invoiceNo,
    labUid,
    labName: settings.labName,
    partnerCode,
    refererId,
    partnerName: refererName,
    patientTitle: detail.patientSnapshot.title || '',
    patientName: detail.patientSnapshot.fullName || '',
    age: Number(detail.patientSnapshot.age ?? 0),
    ageUnit: detail.patientSnapshot.ageUnit,
    gender: detail.patientSnapshot.gender,
    mobile: detail.patientSnapshot.mobile || '',
    email: detail.patientSnapshot.email || '',
    address: detail.patientSnapshot.address || '',
    notes: detail.doctorName ? `Doctor: ${detail.doctorName}` : '',
    partnerPriceApplied: Boolean(detail.partnerPriceApplied),
    items: (detail.billingItems ?? []).map((bi) => ({
      kind: bi.itemType,
      id: bi.refId,
      code: bi.code,
      name: bi.name,
      mrp: Number(bi.unitPrice ?? 0),
      effectivePrice: Number(bi.netAmount ?? bi.unitPrice ?? 0),
      sampleType: '',
      sampleBarcode: '',
    })),
    sampleBarcodes: [],
    status: detail.status === 'completed' ? 'completed' : 'confirmed',
    source: 'lab_direct',
    visitId: detail.id,
    invoiceNo: detail.invoiceNo,
    uid: detail.patientSnapshot.uid,
    reportToken: detail.reportToken || '',
    createdAtIso: detail.visitDate || detail.createdAt || nowIso,
    updatedAtIso: nowIso,
  };
}

/**
 * Automatically mirrors a lab-registered visit (with a selected non-SELF referer)
 * into `partnerBookings/visit_${visit.id}` so the partner sees it immediately in
 * their web portal (`My Bookings`, `My Patients`, `Test Reports`, `Analytics`).
 * If switched back to `SELF`, removes any previously synced `visit_${visit.id}` doc.
 */
export async function syncDirectVisitToPartnerPortal(
  detail: VisitDetail,
  labUid: string,
  settings: Pick<LabSettings, 'labName'>,
): Promise<boolean> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return false;
  const docId = `visit_${detail.id}`;
  const payload = buildDirectVisitPartnerBookingPayload(detail, labUid, settings);
  if (!payload) {
    await deleteDoc(doc(services.db, 'partnerBookings', docId)).catch(() => undefined);
    return false;
  }
  await setDoc(doc(services.db, 'partnerBookings', docId), stripUndefinedDeep(payload), { merge: true });
  return true;
}

export async function deleteDirectVisitFromPartnerPortal(visitId: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return;
  await deleteDoc(doc(services.db, 'partnerBookings', `visit_${visitId}`)).catch(() => undefined);
}
