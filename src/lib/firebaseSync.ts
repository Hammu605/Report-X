import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  setDoc,
  where,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import { FIREBASE_CONFIG, RECENT_HISTORY_MAX_ITEMS } from '../shared/firebaseConfig';
import { buildQrPortalReportHtml } from '../shared/printTemplates';
import {
  buildDesignedInvoiceAssets,
  deleteDirectVisitFromPartnerPortal,
  syncAllActivePartnerPortals,
  syncDirectVisitToPartnerPortal,
} from './partnerPortalService';
import type {
  LabSettings,
  Patient,
  PublicReportPayload,
  QcControl,
  QcEntry,
  RecentHistoryItem,
  RecentHistoryMap,
  RecentHistoryScope,
  Referer,
  ReportPrintOptions,
  SyncBundleCleanTargets,
  SyncBundlePayload,
  SyncEntityRef,
  SyncPackageBundle,
  SyncTestGroupBundle,
  SyncVisitBundle,
} from '../shared/types';
import { labApi, registerMutationHook } from './api';
import { syncGlobalCatalogueToLocal } from './globalCatalogueService';
import { deleteRefererPartnerPortalProfile, reconcileDeletedReferersInPortal } from './partnerPortalService';

export interface CloudUserInfo {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL?: string;
}

export interface CloudSyncSnapshot {
  authReady: boolean;
  user: CloudUserInfo | null;
  syncing: boolean;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastSummary: string | null;
  online: boolean;
}

type SnapshotListener = (snap: CloudSyncSnapshot) => void;
type PullAppliedListener = () => void;

const FIRESTORE_SAFE_DOC_BYTES = 920_000;
const PULL_OVERLAP_MS = 120_000;

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let initialized = false;
let authEpoch = 0;
let activeSyncState: { epoch: number; promise: Promise<void> } | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let periodicTimer: ReturnType<typeof setInterval> | null = null;
let authReadyTimeout: ReturnType<typeof setTimeout> | null = null;
let profileSyncedUid: string | null = null;

function isEpochActive(epoch: number, uid?: string): boolean {
  if (authEpoch !== epoch) return false;
  if (uid && snapshot.user?.uid !== uid && authInstance?.currentUser?.uid !== uid) return false;
  return true;
}

let snapshot: CloudSyncSnapshot = {
  authReady: false,
  user: null,
  syncing: false,
  lastSyncedAt: null,
  lastError: null,
  lastSummary: null,
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
};
let cloudEntitlementAllowed = false;

export function setCloudSyncEntitlement(allowed: boolean): void {
  cloudEntitlementAllowed = allowed;
}

const listeners = new Set<SnapshotListener>();
const pullListeners = new Set<PullAppliedListener>();

function emitSnapshot(patch: Partial<CloudSyncSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  listeners.forEach((fn) => fn(snapshot));
}

export function getFirebaseServices(): { app: FirebaseApp; auth: Auth; db: Firestore } {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  }
  if (!authInstance) {
    try {
      authInstance = initializeAuth(appInstance, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      });
    } catch {
      authInstance = getAuth(appInstance);
    }
  }
  if (!dbInstance) {
    dbInstance = getFirestore(appInstance);
  }
  return { app: appInstance, auth: authInstance, db: dbInstance };
}

function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

function utf8ByteLength(obj: unknown): number {
  return new TextEncoder().encode(JSON.stringify(obj)).byteLength;
}

function capRecentHistoryMap(map: RecentHistoryMap): RecentHistoryMap {
  const capped: RecentHistoryMap = {};
  (Object.keys(map) as RecentHistoryScope[]).forEach((scope) => {
    const arr = map[scope];
    if (Array.isArray(arr)) {
      capped[scope] = arr.slice(0, RECENT_HISTORY_MAX_ITEMS);
    }
  });
  return capped;
}

function mergeTwoRecentMaps(a: RecentHistoryMap, b: RecentHistoryMap): RecentHistoryMap {
  const out: RecentHistoryMap = {};
  const scopes = new Set<RecentHistoryScope>([
    ...(Object.keys(a) as RecentHistoryScope[]),
    ...(Object.keys(b) as RecentHistoryScope[]),
  ]);
  for (const scope of scopes) {
    const combined = new Map<string, RecentHistoryItem>();
    for (const list of [a[scope] ?? [], b[scope] ?? []]) {
      for (const item of list) {
        const clean = String(item?.value ?? '').trim();
        if (!clean) continue;
        const usedAt = String(item?.usedAt || '');
        const key = clean.toLowerCase();
        const prev = combined.get(key);
        if (!prev || usedAt > prev.usedAt) {
          combined.set(key, { value: clean, usedAt });
        }
      }
    }
    out[scope] = Array.from(combined.values())
      .sort((x, y) => y.usedAt.localeCompare(x.usedAt) || x.value.localeCompare(y.value))
      .slice(0, RECENT_HISTORY_MAX_ITEMS);
  }
  return out;
}

function toCloudUser(u: User | null): CloudUserInfo | null {
  if (!u) return null;
  return {
    uid: u.uid,
    email: u.email || 'Connected Account',
    emailVerified: Boolean(u.emailVerified),
    displayName: u.displayName || u.email || 'Report-X User',
    photoURL: u.photoURL || undefined,
  };
}

export function getCloudSyncSnapshot(): CloudSyncSnapshot {
  return snapshot;
}

export function subscribeCloudSync(listener: SnapshotListener): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

export function subscribeRemotePullApplied(listener: PullAppliedListener): () => void {
  pullListeners.add(listener);
  return () => {
    pullListeners.delete(listener);
  };
}

export function initCloudSync(): void {
  if (initialized) return;
  initialized = true;
  registerMutationHook(scheduleBackgroundSync);

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      emitSnapshot({ online: true });
      if (snapshot.user) {
        syncNow('online-reconnect').catch(() => undefined);
      }
    });
    window.addEventListener('offline', () => {
      emitSnapshot({ online: false });
    });
  }

  if (authReadyTimeout) clearTimeout(authReadyTimeout);
  authReadyTimeout = setTimeout(() => {
    if (!snapshot.authReady) {
      emitSnapshot({
        authReady: true,
        user: null,
        lastError: 'Session check timed out. Please sign in again.',
      });
    }
  }, 7000);

  try {
    const { auth } = getFirebaseServices();
    onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        if (authReadyTimeout) {
          clearTimeout(authReadyTimeout);
          authReadyTimeout = null;
        }
        const prevUid = snapshot.user?.uid ?? null;
        const nextUser = toCloudUser(firebaseUser);
        const nextUid = nextUser?.uid ?? null;
        if (prevUid !== nextUid) {
          authEpoch += 1;
          cloudEntitlementAllowed = false;
          activeSyncState = null;
          if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
          }
        }
        const myEpoch = authEpoch;

        try {
          if (nextUser) {
            await labApi.activateAccountSession(nextUser.uid);
          } else {
            await labApi.clearAccountSession();
          }
        } catch (err) {
          if (authEpoch !== myEpoch) return;
          const msg = err instanceof Error ? err.message : 'Could not open local lab session';
          emitSnapshot({ authReady: true, user: null, syncing: false, lastError: msg });
          return;
        }

        if (authEpoch !== myEpoch) return;
        emitSnapshot({ authReady: true, user: nextUser, lastError: null });
      },
      (err) => {
        if (authReadyTimeout) {
          clearTimeout(authReadyTimeout);
          authReadyTimeout = null;
        }
        authEpoch += 1;
        cloudEntitlementAllowed = false;
        labApi.clearAccountSession().catch(() => undefined);
        emitSnapshot({
          authReady: true,
          user: null,
          syncing: false,
          lastError: err instanceof Error ? err.message : 'Authentication session error',
        });
      },
    );
  } catch (err) {
    if (authReadyTimeout) {
      clearTimeout(authReadyTimeout);
      authReadyTimeout = null;
    }
    const msg = err instanceof Error ? err.message : 'Cloud initialization failed';
    emitSnapshot({ authReady: true, user: null, lastError: msg });
  }

  if (periodicTimer) clearInterval(periodicTimer);
  periodicTimer = setInterval(() => {
    const visible = typeof document === 'undefined' || document.visibilityState !== 'hidden';
    if (visible && snapshot.user && !snapshot.syncing && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncNow('periodic').catch(() => undefined);
    }
  }, 300_000);
}

export function scheduleBackgroundSync(): void {
  initCloudSync();
  if (!snapshot.user || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    syncNow('auto-after-save').catch(() => undefined);
  }, 1500);
}

export async function signInWithGoogleDesktopFlow(): Promise<CloudUserInfo> {
  initCloudSync();
  emitSnapshot({ syncing: true, lastError: null, lastSummary: 'Waiting for Google sign-in in browser...' });
  try {
    const res = await labApi.signInWithGoogle();
    return await signInWithGoogleIdToken(res.idToken);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
    emitSnapshot({ syncing: false, lastError: msg });
    throw err;
  }
}

export async function signInWithGoogleIdToken(idToken: string): Promise<CloudUserInfo> {
  initCloudSync();
  const trimmed = idToken.trim();
  if (!trimmed) {
    throw new Error('Google ID token cannot be empty.');
  }
  emitSnapshot({ syncing: true, lastError: null, lastSummary: 'Verifying Gmail session...' });
  const signInEpoch = ++authEpoch;
  activeSyncState = null;
  try {
    const { auth } = getFirebaseServices();
    await auth.authStateReady();
    const cred = GoogleAuthProvider.credential(trimmed);
    const result = await signInWithCredential(auth, cred);
    const user = toCloudUser(result.user);
    if (!user) throw new Error('Could not resolve signed-in Gmail user.');
    await labApi.activateAccountSession(user.uid);
    if (authEpoch < signInEpoch) return user;
    emitSnapshot({ authReady: true, user, syncing: false, lastError: null });
    return user;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid or expired Google login token.';
    emitSnapshot({ syncing: false, lastError: msg });
    throw err;
  }
}

export async function signOutCloud(): Promise<void> {
  authEpoch += 1;
  cloudEntitlementAllowed = false;
  activeSyncState = null;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  const { auth } = getFirebaseServices();
  await signOut(auth);
  await labApi.clearAccountSession();
  emitSnapshot({
    authReady: true,
    user: null,
    syncing: false,
    lastSyncedAt: null,
    lastError: null,
    lastSummary: 'Signed out of Gmail sync',
  });
}

async function fetchCollectionSince<T>(
  db: Firestore,
  uid: string,
  colName: string,
  since: string | null,
): Promise<T[]> {
  const colRef = collection(db, 'users', uid, colName);
  const q = since ? query(colRef, where('updatedAt', '>', since)) : colRef;
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as T);
}

function lookbackCursor(cursorIso: string): string {
  const ms = Date.parse(cursorIso);
  if (Number.isNaN(ms)) return cursorIso;
  return new Date(Math.max(0, ms - PULL_OVERLAP_MS)).toISOString();
}

export async function syncNow(_reason = 'manual'): Promise<void> {
  initCloudSync();
  if (!cloudEntitlementAllowed) return;
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (!currentUser) return;
  const uid = currentUser.uid;
  const myEpoch = authEpoch;

  if (activeSyncState && activeSyncState.epoch === myEpoch) {
    return activeSyncState.promise;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitSnapshot({ online: false, lastSummary: 'Offline — changes queued locally' });
    return;
  }

  const runPromise = (async () => {
    emitSnapshot({ syncing: true, lastError: null });
    try {
      await labApi.activateAccountSession(uid);
      if (!isEpochActive(myEpoch, uid)) return;

      // 1. PULL remote changes first using lookback window over max remote timestamp (clock-skew safe)
      const storedCursor = await labApi.getSyncState(`last_pulled_at_${uid}`);
      const querySince = storedCursor ? lookbackCursor(storedCursor) : null;

      const settingsDoc = await getDoc(doc(db, 'users', uid, 'meta', 'settings'));
      const recentDoc = await getDoc(doc(db, 'users', uid, 'meta', 'recentHistory'));

      const [categories, referers, testGroups, testPackages, patients, visits, qcControls, qcEntries] =
        await Promise.all([
          fetchCollectionSince<SyncBundlePayload['categories'][number]>(db, uid, 'categories', querySince),
          fetchCollectionSince<Referer & { deletedAt: string | null }>(db, uid, 'referers', querySince),
          fetchCollectionSince<SyncTestGroupBundle>(db, uid, 'testGroups', querySince),
          fetchCollectionSince<SyncPackageBundle>(db, uid, 'testPackages', querySince),
          fetchCollectionSince<Patient & { deletedAt: string | null }>(db, uid, 'patients', querySince),
          fetchCollectionSince<SyncVisitBundle>(db, uid, 'visits', querySince),
          fetchCollectionSince<QcControl & { deletedAt: string | null }>(db, uid, 'qcControls', querySince),
          fetchCollectionSince<QcEntry & { updatedAt: string; deletedAt: string | null }>(
            db,
            uid,
            'qcEntries',
            querySince,
          ),
        ]);

      if (!isEpochActive(myEpoch, uid)) return;

      const remoteBundle: Partial<SyncBundlePayload> = {
        settings: settingsDoc.exists() ? (settingsDoc.data() as LabSettings) : null,
        categories,
        referers,
        testGroups,
        testPackages,
        patients,
        visits,
        qcControls,
        qcEntries,
        recentHistory: recentDoc.exists() ? capRecentHistoryMap(recentDoc.data() as RecentHistoryMap) : undefined,
      };

      const { appliedCount } = await labApi.applyRemoteSyncBundle(remoteBundle);
      if (!isEpochActive(myEpoch, uid)) return;

      let globalCatApplied = 0;
      try {
        globalCatApplied = await syncGlobalCatalogueToLocal();
      } catch {
        // Non-fatal if global catalogue rules aren't deployed yet
      }
      if (!isEpochActive(myEpoch, uid)) return;

      // Advance pull cursor to latest timestamp actually seen from remote (fallback to storedCursor or now on initial empty sync)
      const allRemoteTimes: string[] = [];
      if (remoteBundle.settings?.updatedAt) allRemoteTimes.push(remoteBundle.settings.updatedAt);
      for (const list of [categories, referers, testGroups, testPackages, patients, visits, qcControls, qcEntries]) {
        for (const item of list) {
          if (item.updatedAt) allRemoteTimes.push(item.updatedAt);
        }
      }
      const nextCursor = allRemoteTimes.sort().pop() ?? storedCursor ?? new Date().toISOString();
      await labApi.setSyncState(`last_pulled_at_${uid}`, nextCursor);
      if (!isEpochActive(myEpoch, uid)) return;

      // 1b. Auto-purge expired (>7-day) recovery partners locally and permanently remove from Firestore
      const expiredReferers = await labApi.purgeExpiredDeletedReferers().catch(() => []);
      if (expiredReferers.length > 0 && isEpochActive(myEpoch, uid)) {
        await Promise.all(
          expiredReferers.map((exp) => deleteRefererPartnerPortalProfile(exp, uid, true).catch(() => undefined)),
        );
      }

      // 2. PUSH local dirty changes with per-write error isolation & 1 MiB size checks
      const dirty = await labApi.exportDirtySyncBundle();
      const succeededClean: SyncBundleCleanTargets = {
        settingsUpdatedAt: null,
        categories: [],
        referers: [],
        testGroups: [],
        testPackages: [],
        patients: [],
        visits: [],
        qcControls: [],
        qcEntries: [],
      };
      const writeErrors: string[] = [];
      const tasks: Promise<void>[] = [];

      const trackWrite = (label: string, fn: () => Promise<void>, onSuccess?: () => void) => {
        tasks.push(
          fn()
            .then(() => {
              onSuccess?.();
            })
            .catch((e) => {
              const msg = e instanceof Error ? e.message : String(e);
              writeErrors.push(`${label}: ${msg}`);
            }),
        );
      };

      if (dirty.settings) {
        const cleanSettings = stripUndefined(dirty.settings);
        const bytes = utf8ByteLength(cleanSettings);
        if (bytes > FIRESTORE_SAFE_DOC_BYTES) {
          writeErrors.push(
            `Settings images exceed Firestore 1 MiB limit (${Math.round(bytes / 1024)} KB) — use smaller/compressed images in Settings/Page Setup.`,
          );
        } else {
          trackWrite(
            'settings',
            () => setDoc(doc(db, 'users', uid, 'meta', 'settings'), cleanSettings),
            () => {
              succeededClean.settingsUpdatedAt = dirty.cleanTargets.settingsUpdatedAt ?? dirty.settings!.updatedAt;
            },
          );
        }
      }

      const cappedRecent = stripUndefined(capRecentHistoryMap(dirty.recentHistory));
      const recentHash = JSON.stringify(cappedRecent);
      const lastRecentHash = await labApi.getSyncState(`recent_history_hash_${uid}`);
      if (recentHash !== lastRecentHash) {
        trackWrite('recentHistory', async () => {
          await runTransaction(db, async (tx) => {
            const ref = doc(db, 'users', uid, 'meta', 'recentHistory');
            const curSnap = await tx.get(ref);
            const merged = curSnap.exists()
              ? mergeTwoRecentMaps(curSnap.data() as RecentHistoryMap, cappedRecent)
              : cappedRecent;
            tx.set(ref, merged);
          });
          await labApi.setSyncState(`recent_history_hash_${uid}`, recentHash);
        });
      }

      const pushCollection = <T extends { id: string }>(
        colName: string,
        items: T[],
        cleanRefs: SyncEntityRef[],
        targetArr: SyncEntityRef[],
      ) => {
        items.forEach((item, idx) => {
          const payload = stripUndefined(item);
          trackWrite(
            `${colName}/${item.id}`,
            () => setDoc(doc(db, 'users', uid, colName, item.id), payload),
            () => {
              if (cleanRefs[idx]) targetArr.push(cleanRefs[idx]);
            },
          );
        });
      };

      pushCollection('categories', dirty.categories, dirty.cleanTargets.categories, succeededClean.categories);
      pushCollection('referers', dirty.referers, dirty.cleanTargets.referers, succeededClean.referers);
      if (dirty.referers.some((r) => Boolean(r.deletedAt) || !r.partnerLoginEnabled)) {
        trackWrite(
          'partnerPortal/reconcileDeleted',
          () => reconcileDeletedReferersInPortal(dirty.referers, uid),
        );
      }
      pushCollection('testGroups', dirty.testGroups, dirty.cleanTargets.testGroups, succeededClean.testGroups);
      pushCollection('testPackages', dirty.testPackages, dirty.cleanTargets.testPackages, succeededClean.testPackages);
      pushCollection('patients', dirty.patients, dirty.cleanTargets.patients, succeededClean.patients);
      pushCollection('qcControls', dirty.qcControls, dirty.cleanTargets.qcControls, succeededClean.qcControls);
      pushCollection('qcEntries', dirty.qcEntries, dirty.cleanTargets.qcEntries, succeededClean.qcEntries);

      const runtimeMeta = await labApi
        .getRuntimeInfo()
        .catch(() => ({ isPortable: false, dataDir: '', version: '1.9.1' }));
      const activeSettings = dirty.settings ?? (await labApi.getSettings());
      if (dirty.settings) {
        trackWrite('partnerPortal/syncAllSettings', () => syncAllActivePartnerPortals(activeSettings));
      }
      const hasAnyDirtyPayload =
        Boolean(dirty.settings) ||
        dirty.categories.length > 0 ||
        dirty.referers.length > 0 ||
        dirty.testGroups.length > 0 ||
        dirty.testPackages.length > 0 ||
        dirty.patients.length > 0 ||
        dirty.visits.length > 0 ||
        dirty.qcControls.length > 0 ||
        dirty.qcEntries.length > 0;
      if (hasAnyDirtyPayload || profileSyncedUid !== uid) {
        trackWrite(
          'profile',
          () =>
            setDoc(
              doc(db, 'users', uid, 'meta', 'profile'),
              stripUndefined({
                uid,
                email: currentUser.email || '',
                displayName: currentUser.displayName || '',
                photoURL: currentUser.photoURL || '',
                labName: activeSettings.labName || 'Report-X Pathology Lab',
                appVersion: runtimeMeta.version,
                isPortable: runtimeMeta.isPortable,
                lastLoginAt: new Date().toISOString(),
                lastSyncedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                collectionsGuide: {
                  patients: 'Patient master records (name, mobile, age, gender, UID)',
                  visits: 'Patient visits, tests ordered, entered results, bills & QR tokens',
                  testGroups: 'Test catalogue parameters, units & normal reference ranges',
                  testPackages: 'Health checkup packages',
                  categories: 'Department headings (Biochemistry, Hematology, etc.)',
                  referers: 'Referring doctors & labs',
                  qcControls_and_qcEntries: 'Internal QC targets & daily Levey-Jennings entries',
                  meta_settings: 'Lab header/footer, paper margins & watermark design',
                  meta_recentHistory: 'Quick-fill dropdown history (max 10 per field)',
                  publicReports: 'Top-level patient QR report view opened on phone scan',
                },
              }),
              { merge: true },
            ),
          () => {
            profileSyncedUid = uid;
          },
        );
      }
      dirty.visits.forEach((v, idx) => {
        const visitPayload = stripUndefined(v);
        trackWrite(
          `visits/${v.id}`,
          async () => {
            await setDoc(doc(db, 'users', uid, 'visits', v.id), visitPayload);
            if (v.deletedAt) {
              if (v.reportToken && /^[A-Za-z0-9_-]{10,64}$/.test(v.reportToken)) {
                try {
                  const pubRef = doc(db, 'publicReports', v.reportToken);
                  const existing = await getDoc(pubRef);
                  if (existing.exists() && existing.data()?.ownerUid === uid) {
                    await deleteDoc(pubRef);
                  }
                } catch {
                  // Ignore missing/inaccessible public QR docs for already-deleted visits
                }
              }
              await deleteDirectVisitFromPartnerPortal(v.id);
              return;
            }

            let targetToken = v.reportToken;
            if (!targetToken || !/^[A-Za-z0-9_-]{10,64}$/.test(targetToken)) {
              targetToken = await labApi.rotateVisitReportToken(v.id);
              await setDoc(doc(db, 'users', uid, 'visits', v.id), {
                ...visitPayload,
                reportToken: targetToken,
                updatedAt: new Date().toISOString(),
              });
            }

            try {
              await publishVisitPublicReportInternal(db, uid, v.id, activeSettings);
            } catch (qrErr) {
              const code = (qrErr as { code?: string })?.code ?? '';
              const msg = qrErr instanceof Error ? qrErr.message : String(qrErr);
              if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
                const rotatedToken = await labApi.rotateVisitReportToken(v.id);
                await setDoc(doc(db, 'users', uid, 'visits', v.id), {
                  ...visitPayload,
                  reportToken: rotatedToken,
                  updatedAt: new Date().toISOString(),
                });
                await publishVisitPublicReportInternal(db, uid, v.id, activeSettings);
              } else {
                throw qrErr;
              }
            }

            // Mirror direct lab-registered referer visits to the partner's portal (non-fatal)
            try {
              const latestDetail = await labApi.getPatientDetail(v.id);
              await syncDirectVisitToPartnerPortal(latestDetail, uid, activeSettings);
            } catch {
              // Do not fail core visit sync if partner mirror write is transiently unavailable
            }
          },
          () => {
            if (dirty.cleanTargets.visits[idx]) succeededClean.visits.push(dirty.cleanTargets.visits[idx]);
          },
        );
      });

      await Promise.all(tasks);
      if (!isEpochActive(myEpoch, uid)) return;
      await labApi.markSyncBundleClean(succeededClean);
      if (!isEpochActive(myEpoch, uid)) return;

      const totalApplied = appliedCount + globalCatApplied;
      const pushedCount =
        (succeededClean.settingsUpdatedAt ? 1 : 0) +
        succeededClean.categories.length +
        succeededClean.referers.length +
        succeededClean.testGroups.length +
        succeededClean.testPackages.length +
        succeededClean.patients.length +
        succeededClean.visits.length +
        succeededClean.qcControls.length +
        succeededClean.qcEntries.length;

      emitSnapshot({
        syncing: false,
        lastSyncedAt: new Date().toISOString(),
        lastError: writeErrors.length > 0 ? writeErrors[0] : null,
        lastSummary:
          writeErrors.length > 0
            ? `Partial sync (${pushedCount} uploaded, ${totalApplied} pulled, ${writeErrors.length} warning)`
            : `Synced (${pushedCount} uploaded, ${totalApplied} pulled)`,
      });

      if (totalApplied > 0 && isEpochActive(myEpoch, uid)) {
        pullListeners.forEach((fn) => fn());
      }
    } catch (err) {
      if (isEpochActive(myEpoch, uid)) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed';
        emitSnapshot({ syncing: false, lastError: msg });
      }
      throw err;
    } finally {
      if (activeSyncState?.epoch === myEpoch) {
        activeSyncState = null;
      }
    }
  })();

  activeSyncState = { epoch: myEpoch, promise: runPromise };
  return runPromise;
}

async function compressImageDataUrlForQr(dataUrl: string, maxWidth = 1000, quality = 0.72): Promise<string> {
  if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') return '';
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

async function publishVisitPublicReportInternal(
  db: Firestore,
  uid: string,
  visitId: string,
  settings: LabSettings,
  previewOverrides?: Partial<ReportPrintOptions>,
  preloadedDetail?: import('../shared/types').VisitDetail,
): Promise<void> {
  const detail = preloadedDetail ?? (await labApi.getPatientDetail(visitId));
  if (!detail.reportToken || detail.reportToken.length < 10) return;

  let printableHtml = buildQrPortalReportHtml(detail, settings, previewOverrides);
  if (utf8ByteLength(printableHtml) > FIRESTORE_SAFE_DOC_BYTES - 20_000) {
    // First compress the selected reference letterhead image to keep the EXACT letterhead visible on QR scans under 1 MiB
    const sourceBg =
      previewOverrides?.customLetterheadDataUrl ||
      settings.fullPageImageDataUrl ||
      '';
    if (sourceBg) {
      for (const [maxW, q] of [
        [1050, 0.72],
        [850, 0.58],
        [680, 0.45],
      ] as const) {
        const compressed = await compressImageDataUrlForQr(sourceBg, maxW, q);
        if (!compressed) continue;
        const candidate = buildQrPortalReportHtml(
          detail,
          { ...settings, fullPageImageDataUrl: compressed, watermarkDataUrl: '' },
          { ...previewOverrides, customLetterheadDataUrl: compressed },
        );
        if (utf8ByteLength(candidate) <= FIRESTORE_SAFE_DOC_BYTES - 20_000) {
          printableHtml = candidate;
          break;
        }
      }
    }
  }
  if (utf8ByteLength(printableHtml) > FIRESTORE_SAFE_DOC_BYTES - 20_000) {
    printableHtml = buildQrPortalReportHtml(
      detail,
      {
        ...settings,
        fullPageImageDataUrl: '',
        bannerDataUrl: '',
        watermarkDataUrl: '',
      },
      { ...previewOverrides, customLetterheadDataUrl: '' },
    );
  }

  const designedAssets = buildDesignedInvoiceAssets(settings, 140_000);
  const includeDesigned =
    utf8ByteLength(printableHtml) +
      (designedAssets.designedHeaderHtml?.length ?? 0) +
      (designedAssets.designedFooterHtml?.length ?? 0) +
      (designedAssets.designedSignatureHtml?.length ?? 0) <=
    FIRESTORE_SAFE_DOC_BYTES - 25_000;

  const payload: PublicReportPayload & DocumentData = {
    ownerUid: uid,
    token: detail.reportToken,
    uid: detail.patientSnapshot.uid,
    invoiceNo: detail.invoiceNo,
    patientName: `${detail.patientSnapshot.title ? `${detail.patientSnapshot.title} ` : ''}${detail.patientSnapshot.fullName}`.trim(),
    ageGender: `${detail.patientSnapshot.age} ${detail.patientSnapshot.ageUnit} / ${detail.patientSnapshot.gender}`,
    refererName: detail.refererName || 'SELF',
    doctorName: detail.doctorName || '',
    labName: settings.labName,
    visitDate: detail.visitDate,
    status: detail.status,
    printableHtml,
    ...(includeDesigned ? designedAssets : {}),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'publicReports', detail.reportToken), stripUndefined(payload));
}

export async function publishVisitQrReportFromPreview(
  visitId: string,
  activeSettings: LabSettings,
  previewOptions: Partial<ReportPrintOptions>,
  preloadedDetail?: import('../shared/types').VisitDetail,
): Promise<boolean> {
  initCloudSync();
  if (!cloudEntitlementAllowed) return false;
  const services = getFirebaseServices();
  if (!services) return false;
  await services.auth.authStateReady();
  if (!services.auth.currentUser) return false;
  const uid = services.auth.currentUser.uid;

  let detail = preloadedDetail ?? (await labApi.getPatientDetail(visitId));
  if (!detail.reportToken || !/^[A-Za-z0-9_-]{10,64}$/.test(detail.reportToken)) {
    const token = await labApi.rotateVisitReportToken(visitId);
    detail = { ...detail, reportToken: token };
  }
  try {
    await publishVisitPublicReportInternal(services.db, uid, visitId, activeSettings, previewOptions, detail);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      const rotatedToken = await labApi.rotateVisitReportToken(visitId);
      await publishVisitPublicReportInternal(
        services.db,
        uid,
        visitId,
        activeSettings,
        previewOptions,
        { ...detail, reportToken: rotatedToken },
      );
    } else {
      throw err;
    }
  }
  return true;
}

export async function publishSingleVisitQrReport(visitId: string): Promise<boolean> {
  initCloudSync();
  if (!cloudEntitlementAllowed) return false;
  const { auth, db } = getFirebaseServices();
  await auth.authStateReady();
  if (!auth.currentUser) return false;
  const uid = auth.currentUser.uid;
  const settings = await labApi.getSettings();
  const detail = await labApi.getPatientDetail(visitId);
  if (!detail.reportToken || !/^[A-Za-z0-9_-]{10,64}$/.test(detail.reportToken)) {
    await labApi.rotateVisitReportToken(visitId);
  }
  try {
    await publishVisitPublicReportInternal(db, uid, visitId, settings);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      await labApi.rotateVisitReportToken(visitId);
      await publishVisitPublicReportInternal(db, uid, visitId, settings);
    } else {
      throw err;
    }
  }
  return true;
}
