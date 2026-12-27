import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AUTH_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { resolvePartnerLinePrice } from '../shared/partnerPricing';
import type {
  LabSettings,
  PartnerBookingRecord,
  Referer,
  TestGroup,
  TestPackage,
} from '../shared/types';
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
  refererId: string;
  partnerName: string;
  refererType: string;
  email: string;
  phone: string;
  showNameInReport: boolean;
  partnerPriceEnabled: boolean;
  partnerDiscountPercent: number;
  partnerBookingEnabled: boolean;
  partnerLoginEnabled: boolean;
  letterheadEnabled: boolean;
  letterheadDataUrl: string;
  letterheadHeaderCm: number;
  letterheadFooterCm: number;
  accessCodeHash?: string;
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
  const passcodeHash =
    cleanPass.length >= 4 ? await sha256Hex(`${partnerCode}:${cleanPass}`) : undefined;
  const emailPasswordHash =
    cleanPass.length >= 4 && emailLower ? await sha256Hex(`${emailLower}:${cleanPass}`) : undefined;

  const docPayload: Record<string, unknown> = stripUndefinedDeep({
    partnerCode,
    labUid,
    labName: settings.labName,
    labPhone: settings.phones ?? '',
    labAddress: settings.address ?? '',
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
    letterheadEnabled: Boolean(referer.letterheadEnabled),
    letterheadDataUrl: referer.letterheadEnabled ? referer.letterheadDataUrl ?? '' : '',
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

  if (emailLower) {
    const emailKey = await derivePartnerEmailKey(emailLower);
    const indexPayload: Record<string, unknown> = {
      emailLower,
      partnerCode,
      labUid,
      partnerLoginEnabled: Boolean(referer.partnerLoginEnabled),
      updatedAtIso: new Date().toISOString(),
    };
    if (emailPasswordHash) {
      indexPayload.passwordHash = emailPasswordHash;
    }
    await setDoc(doc(services.db, 'partnerLoginIndex', emailKey), indexPayload, { merge: true });
  }
  return { synced: true, partnerCode };
}

export async function listLabPartnerBookings(): Promise<PartnerBookingRecord[]> {
  const services = getFirebaseServices();
  if (!services || !services.auth.currentUser) return [];
  const labUid = services.auth.currentUser.uid;
  const q = query(
    collection(services.db, 'partnerBookings'),
    where('labUid', '==', labUid),
    orderBy('createdAtIso', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PartnerBookingRecord, 'id'>) }));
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
