import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  isAdminEmail,
  isContributorEmail,
} from '../shared/subscriptionHelpers';
import type {
  GlobalTestCatalogueEntry,
  SyncTestGroupBundle,
  TestGroup,
  TestSubmissionRecord,
} from '../shared/types';
import { labApi } from './api';
import { getFirebaseServices } from './firebaseSync';

function sanitizeCodeKey(code: string): string {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  return clean || `TEST_${Date.now()}`;
}

export function stripUndefinedDeep<T>(val: T): T {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefinedDeep(v);
    }
    return out as T;
  }
  return val;
}

export function testGroupToSyncBundle(grp: TestGroup): SyncTestGroupBundle {
  const now = new Date().toISOString();
  return {
    id: grp.id,
    code: grp.code,
    name: grp.name,
    nameOnReport: grp.nameOnReport ?? '',
    reportType: grp.reportType ?? 'PARAMETERS',
    defaultPlainText: grp.defaultPlainText ?? '',
    category: grp.category ?? '',
    mrp: Number(grp.mrp ?? 0),
    partnerPrice: Number(grp.partnerPrice ?? 0),
    sampleType: grp.sampleType ?? '',
    defaultMethod: grp.defaultMethod ?? '',
    defaultRemarks: grp.defaultRemarks ?? '',
    active: grp.active !== false,
    createdAt: grp.createdAt || now,
    updatedAt: grp.updatedAt || now,
    deletedAt: grp.deletedAt ?? null,
    parameters: (grp.parameters ?? []).map((p, idx) => ({
      id: p.id,
      code: p.code,
      sectionHeading: p.sectionHeading ?? '',
      name: p.name,
      unit: p.unit ?? '',
      inputType: p.inputType,
      options: p.options ?? [],
      formula: p.formula ?? '',
      method: p.method ?? '',
      sortOrder: p.sortOrder ?? idx + 1,
      createdAt: grp.createdAt || now,
      updatedAt: grp.updatedAt || now,
      deletedAt: null,
      ranges: (p.ranges ?? []).map((r) => ({
        id: r.id,
        gender: r.gender,
        ageMinDays: Number(r.ageMinDays ?? 0),
        ageMaxDays: Number(r.ageMaxDays ?? 45000),
        low: r.low === undefined ? null : r.low,
        high: r.high === undefined ? null : r.high,
        displayText: r.displayText ?? '',
        createdAt: grp.createdAt || now,
        updatedAt: grp.updatedAt || now,
        deletedAt: null,
      })),
    })),
  };
}

export async function submitTestGroupForApproval(
  grp: TestGroup,
  submittedAction: 'new' | 'update',
  changeNote: string,
): Promise<TestSubmissionRecord> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to submit tests to Admin.');
  if (!isContributorEmail(user.email, user.emailVerified) && !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Only authorized contributors can submit tests for global review.');
  }

  const now = new Date().toISOString();
  const subId = `${sanitizeCodeKey(grp.code)}_${Date.now()}`;
  const record: TestSubmissionRecord = {
    id: subId,
    code: grp.code.trim().toUpperCase(),
    submittedAction,
    submittedByUid: user.uid,
    submittedByEmail: (user.email || '').toLowerCase(),
    submittedByName: user.displayName || user.email || 'Contributor',
    changeNote: changeNote.trim(),
    status: 'pending',
    reviewNote: '',
    reviewedByEmail: '',
    reviewedAtIso: '',
    createdAtIso: now,
    updatedAtIso: now,
    testGroup: {
      ...testGroupToSyncBundle(grp),
      updatedAt: now,
    },
  };
  await setDoc(doc(db, 'testSubmissions', subId), stripUndefinedDeep(record));
  return record;
}

export async function listMyTestSubmissions(): Promise<TestSubmissionRecord[]> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return [];
  if (!isContributorEmail(user.email, user.emailVerified) && !isAdminEmail(user.email, user.emailVerified)) {
    return [];
  }
  const q = isAdminEmail(user.email, user.emailVerified)
    ? query(collection(db, 'testSubmissions'), orderBy('createdAtIso', 'desc'))
    : query(
        collection(db, 'testSubmissions'),
        where('submittedByUid', '==', user.uid),
        orderBy('createdAtIso', 'desc'),
      );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as TestSubmissionRecord);
}

export async function adminListTestSubmissions(): Promise<TestSubmissionRecord[]> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Admin login required.');
  }
  const snap = await getDocs(query(collection(db, 'testSubmissions'), orderBy('createdAtIso', 'desc')));
  return snap.docs.map((d) => d.data() as TestSubmissionRecord);
}

export async function adminListGlobalTests(): Promise<GlobalTestCatalogueEntry[]> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  if (!auth.currentUser) return [];
  const snap = await getDocs(collection(db, 'globalTestCatalogue'));
  return snap.docs
    .map((d) => d.data() as GlobalTestCatalogueEntry)
    .sort((a, b) => a.code.localeCompare(b.code));
}

export async function adminPublishDirectTestGroup(
  grp: TestGroup,
  opts?: { contributorEmail?: string; sourceSubmissionId?: string },
): Promise<GlobalTestCatalogueEntry> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Admin login required to publish global tests.');
  }

  const now = new Date().toISOString();
  const codeKey = sanitizeCodeKey(grp.code);
  const bundle: SyncTestGroupBundle = {
    ...testGroupToSyncBundle(grp),
    createdAt: grp.createdAt || now,
    updatedAt: now,
    deletedAt: null,
  };
  const entry: GlobalTestCatalogueEntry = {
    codeKey,
    code: grp.code.trim().toUpperCase(),
    sourceSubmissionId: opts?.sourceSubmissionId,
    publishedByEmail: (user.email || ADMIN_EMAIL).toLowerCase(),
    contributorEmail: opts?.contributorEmail,
    version: Date.now(),
    publishedAtIso: now,
    updatedAtIso: now,
    testGroup: bundle,
  };
  await setDoc(doc(db, 'globalTestCatalogue', codeKey), stripUndefinedDeep(entry));
  await labApi.applyGlobalCatalogueTests([bundle]);
  return entry;
}

export async function adminApproveTestSubmission(
  submission: TestSubmissionRecord,
  overrideBundle?: SyncTestGroupBundle,
  reviewNote = '',
): Promise<GlobalTestCatalogueEntry> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Admin login required.');
  }

  const now = new Date().toISOString();
  const chosenBundle: SyncTestGroupBundle = {
    ...(overrideBundle ?? submission.testGroup),
    updatedAt: now,
    deletedAt: null,
  };
  const codeKey = sanitizeCodeKey(chosenBundle.code || submission.code);
  const entry: GlobalTestCatalogueEntry = {
    codeKey,
    code: chosenBundle.code.trim().toUpperCase(),
    sourceSubmissionId: submission.id,
    publishedByEmail: (user.email || ADMIN_EMAIL).toLowerCase(),
    contributorEmail: submission.submittedByEmail,
    version: Date.now(),
    publishedAtIso: now,
    updatedAtIso: now,
    testGroup: chosenBundle,
  };

  await setDoc(doc(db, 'globalTestCatalogue', codeKey), stripUndefinedDeep(entry));
  await updateDoc(doc(db, 'testSubmissions', submission.id), {
    status: 'approved',
    reviewNote: reviewNote.trim() || 'Approved and published to all members',
    reviewedByEmail: (user.email || ADMIN_EMAIL).toLowerCase(),
    reviewedAtIso: now,
    updatedAtIso: now,
  });
  await labApi.applyGlobalCatalogueTests([chosenBundle]);
  return entry;
}

export async function adminRejectTestSubmission(submissionId: string, reviewNote: string): Promise<void> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Admin login required.');
  }
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'testSubmissions', submissionId), {
    status: 'rejected',
    reviewNote: reviewNote.trim() || 'Rejected by Admin',
    reviewedByEmail: (user.email || ADMIN_EMAIL).toLowerCase(),
    reviewedAtIso: now,
    updatedAtIso: now,
  });
}

export async function adminDeleteGlobalTest(codeKey: string): Promise<void> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user || !isAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Admin login required.');
  }
  await deleteDoc(doc(db, 'globalTestCatalogue', codeKey));
}

export async function syncGlobalCatalogueToLocal(): Promise<number> {
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return 0;

  const cursorKey = `global_cat_pulled_at_${user.uid}`;
  const storedCursor = await labApi.getSyncState(cursorKey);
  const queryRef = storedCursor
    ? query(collection(db, 'globalTestCatalogue'), where('updatedAtIso', '>', storedCursor))
    : collection(db, 'globalTestCatalogue');

  const snap = await getDocs(queryRef);
  if (snap.empty) return 0;

  const entries = snap.docs.map((d) => d.data() as GlobalTestCatalogueEntry);
  const bundles = entries.map((e) => e.testGroup).filter(Boolean);
  if (bundles.length === 0) return 0;

  const { appliedCount } = await labApi.applyGlobalCatalogueTests(bundles);
  const latestIso = entries
    .map((e) => e.updatedAtIso)
    .filter(Boolean)
    .sort()
    .pop();
  if (latestIso) {
    await labApi.setSyncState(cursorKey, latestIso);
  }
  return appliedCount;
}
