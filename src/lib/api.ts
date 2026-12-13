import type {
  AnalyticsSummary,
  AuditLogEntry,
  BookingRow,
  DashboardStats,
  Gender,
  GlobalSearchResult,
  LabSettings,
  Patient,
  PaymentInput,
  PrintLayoutMode,
  QcControl,
  QcEntry,
  Referer,
  RefererCommissionRow,
  RegisterVisitInput,
  SignRequestRow,
  TestGroup,
  TestPackage,
  VisitDetail,
  VisitListRow,
} from '../shared/types';

export interface LabApiBridge {
  getRuntimeInfo(): Promise<{ isPortable: boolean; dataDir: string; version: string }>;
  getSettings(): Promise<LabSettings>;
  updateSettings(patch: Partial<LabSettings>): Promise<LabSettings>;

  searchPatients(query: string): Promise<GlobalSearchResult[]>;
  findReturning(query: string): Promise<Patient[]>;
  listPatients(filters?: { query?: string; fromDate?: string; toDate?: string; status?: string }): Promise<VisitListRow[]>;
  getPatientDetail(visitId: string): Promise<VisitDetail>;

  registerVisit(input: RegisterVisitInput): Promise<VisitDetail>;
  addBillingItem(visitId: string, item: { kind: 'group' | 'package'; id: string; itemDiscount: number }): Promise<VisitDetail>;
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
      doctorName?: string;
      isHomeCollection?: boolean;
      collectionSlot?: string;
      collectionAddress?: string;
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
      results: Array<{ resultId: string; value: string; note?: string }>;
    }>,
    markAllComplete: boolean,
  ): Promise<VisitDetail>;
  approveVisitTests(visitId: string, visitTestIds?: string[], approverName?: string): Promise<VisitDetail>;
  unapproveVisitTest(visitId: string, visitTestId: string): Promise<VisitDetail>;
  updateVisitTestPageBreak(visitId: string, visitTestId: string, startOnNewPage: boolean): Promise<VisitDetail>;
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
  upsertReferer(input: unknown): Promise<Referer>;
  deleteReferer(id: string): Promise<void>;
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
  backupExport(): Promise<{ saved: boolean; filePath?: string }>;
  backupImport(): Promise<{ restored: boolean; filePath?: string }>;
}

declare global {
  interface Window {
    labApi: LabApiBridge;
  }
}

export const labApi: LabApiBridge = typeof window !== 'undefined' && window.labApi
  ? window.labApi
  : (new Proxy({}, {
      get(_target, prop) {
        return async () => {
          throw new Error(`Electron labApi unavailable in browser preview (${String(prop)})`);
        };
      },
    }) as LabApiBridge);
