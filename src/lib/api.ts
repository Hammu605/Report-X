import type {
  AnalyticsSummary,
  AuditLogEntry,
  BookingRow,
  DashboardStats,
  Gender,
  GlobalSearchResult,
  GoogleAuthBridgeResult,
  LabSettings,
  Patient,
  PaymentInput,
  PrintLayoutMode,
  QcControl,
  QcEntry,
  RecentHistoryScope,
  Referer,
  RefererCommissionRow,
  RegisterVisitInput,
  SignRequestRow,
  SyncBundleCleanTargets,
  SyncBundlePayload,
  TestGroup,
  TestPackage,
  UpdateCheckResult,
  UpdateProgressEvent,
  VisitDetail,
  VisitListRow,
} from '../shared/types';

export interface LabApiBridge {
  getRuntimeInfo(): Promise<{ isPortable: boolean; dataDir: string; version: string }>;
  getDeviceInfo(): Promise<{ deviceHash: string; deviceLabel: string }>;
  getServerTimeMs(): Promise<number | null>;
  activateAccountSession(uid: string): Promise<{ uid: string; dbPath: string; migratedLegacy: boolean }>;
  clearAccountSession(): Promise<void>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  downloadAndInstallUpdate(payload: {
    downloadUrl: string;
    fileName: string;
    version: string;
  }): Promise<{ started: boolean; downloadedPath?: string; message?: string }>;
  openUpdatesFolder(): Promise<string>;
  onUpdateProgress(cb: (ev: UpdateProgressEvent) => void): () => void;
  getSettings(): Promise<LabSettings>;
  updateSettings(patch: Partial<LabSettings>): Promise<LabSettings>;
  listRecentHistory(scope: RecentHistoryScope): Promise<string[]>;
  getSyncState(key: string): Promise<string | null>;
  setSyncState(key: string, value: string): Promise<void>;
  exportDirtySyncBundle(): Promise<SyncBundlePayload>;
  markSyncBundleClean(targets: SyncBundleCleanTargets): Promise<void>;
  applyRemoteSyncBundle(bundle: Partial<SyncBundlePayload>): Promise<{ appliedCount: number }>;
  applyGlobalCatalogueTests(tests: SyncBundlePayload['testGroups']): Promise<{ appliedCount: number }>;
  rotateVisitReportToken(visitId: string): Promise<string>;
  signInWithGoogle(): Promise<GoogleAuthBridgeResult>;

  searchPatients(query: string): Promise<GlobalSearchResult[]>;
  findReturning(query: string): Promise<Patient[]>;
  listPatients(filters?: { query?: string; fromDate?: string; toDate?: string; status?: string }): Promise<VisitListRow[]>;
  getPatientDetail(visitId: string): Promise<VisitDetail>;

  registerVisit(input: RegisterVisitInput): Promise<VisitDetail>;
  addBillingItem(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number; unitPriceOverride?: number },
  ): Promise<VisitDetail>;
  removeBillingItem(visitId: string, billingItemId: string): Promise<VisitDetail>;
  updateVisitDiscount(visitId: string, discount: number): Promise<VisitDetail>;
  updateVisitPrintMode(visitId: string, printMode: PrintLayoutMode): Promise<VisitDetail>;
  updateVisitDetails(
    visitId: string,
    patch: {
      title?: string;
      fullName?: string;
      age?: number;
      ageUnit?: 'Years' | 'Months' | 'Days';
      gender?: Gender;
      mobile?: string;
      email?: string;
      address?: string;
      careOf?: string;
      refererId?: string;
      customRefererName?: string;
      doctorName?: string;
      isHomeCollection?: boolean;
      collectionSlot?: string;
      collectionAddress?: string;
      visitDate?: string;
      sampleCollectedAt?: string;
      completedAt?: string;
    },
  ): Promise<VisitDetail>;
  deleteVisit(visitId: string): Promise<void>;
  recordPayment(visitId: string, payment: PaymentInput): Promise<VisitDetail>;

  listSampleQueue(filter?: 'pending' | 'collected' | 'home' | 'all'): Promise<
    Array<{
      visitTestId: string;
      visitId: string;
      groupCode: string;
      groupName: string;
      sampleType: string;
      sampleCollected: boolean;
      sampleCollectedAt: string | null;
      collectedBy: string;
      isHomeCollection: boolean;
      collectionSlot: string;
      collectionAddress: string;
      uid: string;
      patientName: string;
      ageGender: string;
      invoiceNo: string;
      visitDate: string;
    }>
  >;
  markSamplesCollected(visitTestIds: string[], collectedAt?: string, collectedBy?: string): Promise<void>;
  listReportsQueue(filter?: 'pending' | 'completed' | 'all'): Promise<VisitListRow[]>;
  saveVisitResults(
    visitId: string,
    updates: Array<{
      visitTestId: string;
      remarks?: string;
      plainTextContent?: string;
      status?: 'pending' | 'completed';
      results: Array<{ resultId: string; value: string; note?: string; unit?: string; refDisplay?: string }>;
    }>,
    markAllComplete: boolean,
    reportedAt?: string,
  ): Promise<VisitDetail>;
  approveVisitTests(visitId: string, visitTestIds?: string[], approverName?: string): Promise<VisitDetail>;
  unapproveVisitTest(visitId: string, visitTestId: string): Promise<VisitDetail>;
  updateVisitTestPageBreak(visitId: string, visitTestId: string, startOnNewPage: boolean): Promise<VisitDetail>;
  reorderVisitTests(
    visitId: string,
    visitTestId: string | null,
    direction: 'top' | 'up' | 'down' | 'bottom' | 'reset',
  ): Promise<VisitDetail>;
  listSignRequests(filter?: 'pending' | 'signed' | 'all'): Promise<SignRequestRow[]>;
  listBookings(filter?: 'scheduled' | 'collected' | 'completed' | 'all'): Promise<BookingRow[]>;

  listAuditLogs(filters?: { entityId?: string; limit?: number }): Promise<AuditLogEntry[]>;

  listTestGroups(): Promise<TestGroup[]>;
  syncSeedCatalogue(): Promise<{ addedGroups: number; addedPackages: number; totalGroups: number }>;
  upsertTestGroup(input: unknown): Promise<TestGroup>;
  deleteTestGroup(id: string): Promise<void>;
  bulkUpdateTestGroups(
    updates: Array<{ id: string; name: string; nameOnReport?: string; mrp: number; partnerPrice: number; active: boolean }>,
  ): Promise<number>;
  listTestCategories(): Promise<Array<{ id: string; name: string; sortOrder: number }>>;
  upsertTestCategory(name: string): Promise<{ id: string; name: string; sortOrder: number }>;

  listPackages(): Promise<TestPackage[]>;
  upsertPackage(input: unknown): Promise<TestPackage>;
  deletePackage(id: string): Promise<void>;

  listReferers(): Promise<Referer[]>;
  listDeletedReferers(): Promise<Referer[]>;
  upsertReferer(input: unknown): Promise<Referer>;
  deleteReferer(id: string): Promise<void>;
  restoreReferer(id: string): Promise<Referer>;
  purgeRefererPermanently(id: string): Promise<Referer | null>;
  purgeExpiredDeletedReferers(): Promise<Referer[]>;
  getRefererCommissionReport(range: '7d' | '30d' | 'all'): Promise<RefererCommissionRow[]>;

  listQcControls(): Promise<QcControl[]>;
  upsertQcControl(input: {
    id?: string;
    testName: string;
    parameterName: string;
    controlLevel?: string;
    lotNumber?: string;
    unit?: string;
    targetMean: number;
    sd: number;
  }): Promise<QcControl>;
  recordQcEntry(input: {
    controlId: string;
    measuredValue: number;
    runDate?: string;
    note?: string;
  }): Promise<QcEntry>;
  listQcEntries(controlId?: string): Promise<QcEntry[]>;

  getDashboardStats(range: 'today' | '7d' | '30d'): Promise<DashboardStats>;
  getAnalytics(range: '7d' | '30d' | 'all'): Promise<AnalyticsSummary>;

  printHtml(html: string, options?: { silent?: boolean }): Promise<{ success: boolean; failureReason?: string }>;
  exportPdf(html: string, suggestedFilename: string): Promise<{ saved: boolean; filePath?: string }>;
  batchExportPdfs(
    items: Array<{ html: string; filename: string }>,
  ): Promise<{ saved: boolean; dirPath?: string; count: number; filePaths: string[] }>;
  shareWhatsApp(
    mobile: string,
    message: string,
    pdfHtml: string,
    suggestedFilename: string,
  ): Promise<{ pdfPath: string; url: string }>;
  pickImageDataUrl(): Promise<string | null>;
  pickLetterheadFiles(): Promise<import('../shared/types').PartnerLetterheadFile[]>;
  getPatientPreviousResults(
    patientId: string,
    excludeVisitId?: string,
  ): Promise<Record<string, import('../shared/types').PreviousParamValue[]>>;
  backupExport(): Promise<{ saved: boolean; filePath?: string }>;
  backupImport(): Promise<{ restored: boolean; filePath?: string }>;
}

declare global {
  interface Window {
    labApi: LabApiBridge;
  }
}

const MUTATION_METHODS = new Set<string>([
  'updateSettings',
  'registerVisit',
  'addBillingItem',
  'removeBillingItem',
  'updateVisitDiscount',
  'updateVisitPrintMode',
  'updateVisitDetails',
  'deleteVisit',
  'recordPayment',
  'markSamplesCollected',
  'saveVisitResults',
  'approveVisitTests',
  'unapproveVisitTest',
  'updateVisitTestPageBreak',
  'reorderVisitTests',
  'upsertTestGroup',
  'deleteTestGroup',
  'bulkUpdateTestGroups',
  'upsertTestCategory',
  'upsertPackage',
  'deletePackage',
  'upsertReferer',
  'deleteReferer',
  'restoreReferer',
  'purgeRefererPermanently',
  'upsertQcControl',
  'recordQcEntry',
  'backupImport',
]);

let mutationHook: (() => void) | null = null;

/** Registers a listener invoked after any mutating labApi IPC call completes successfully. */
export function registerMutationHook(cb: () => void): void {
  mutationHook = cb;
}

/**
 * Wraps Electron's contextBridge `labApi` object in a safe proxy over a fresh `{}` target.
 * Wrapping `rawLabApi` directly with `new Proxy(rawLabApi, ...)` throws a Proxy invariant
 * TypeError in Chromium/V8 because contextBridge defines methods as non-writable/non-configurable.
 */
export function createLabApiBridge(targetBridge: LabApiBridge): LabApiBridge {
  return new Proxy({} as LabApiBridge, {
    get(_proxyTarget, prop) {
      const key = String(prop);
      const orig = Reflect.get(targetBridge, prop, targetBridge);
      if (typeof orig !== 'function') return orig;
      if (!MUTATION_METHODS.has(key)) {
        return (...args: unknown[]) => orig.apply(targetBridge, args);
      }
      return async (...args: unknown[]) => {
        const result = await orig.apply(targetBridge, args);
        try {
          mutationHook?.();
        } catch {
          // ignore sync scheduling errors
        }
        return result;
      };
    },
  });
}

const rawLabApi: LabApiBridge | null =
  typeof window !== 'undefined' && window.labApi ? window.labApi : null;

let webLabApiOverride: LabApiBridge | null = null;

export function setWebLabApi(impl: LabApiBridge): void {
  webLabApiOverride = createLabApiBridge(impl);
}

export function isWebMode(): boolean {
  return !rawLabApi && webLabApiOverride !== null;
}

const electronBridge: LabApiBridge | null = rawLabApi ? createLabApiBridge(rawLabApi) : null;

export const labApi: LabApiBridge = new Proxy({} as LabApiBridge, {
  get(_target, prop) {
    if (prop === 'then' || typeof prop === 'symbol') {
      return undefined;
    }
    const active = electronBridge ?? webLabApiOverride;
    if (active) {
      const fn = Reflect.get(active, prop, active);
      return fn;
    }
    if (prop === 'onUpdateProgress') {
      return () => () => undefined;
    }
    return async () => {
      throw new Error(`Electron labApi unavailable in browser preview (${String(prop)})`);
    };
  },
}) as LabApiBridge;
