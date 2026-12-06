import type {
  AnalyticsSummary,
  DashboardStats,
  GlobalSearchResult,
  LabSettings,
  Patient,
  PaymentInput,
  PrintLayoutMode,
  Referer,
  RefererCommissionRow,
  RegisterVisitInput,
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
  recordPayment(visitId: string, payment: PaymentInput): Promise<VisitDetail>;

  listSampleQueue(filter?: 'pending' | 'collected' | 'all'): Promise<
    Array<{
      visitTestId: string;
      visitId: string;
      groupCode: string;
      groupName: string;
      sampleType: string;
      sampleCollected: boolean;
      sampleCollectedAt: string | null;
      uid: string;
      patientName: string;
      ageGender: string;
      invoiceNo: string;
      visitDate: string;
    }>
  >;
  markSamplesCollected(visitTestIds: string[], collectedAt?: string): Promise<void>;
  listReportsQueue(filter?: 'pending' | 'completed' | 'all'): Promise<VisitListRow[]>;
  saveVisitResults(
    visitId: string,
    updates: Array<{
      visitTestId: string;
      remarks?: string;
      status?: 'pending' | 'completed';
      results: Array<{ resultId: string; value: string; note?: string }>;
    }>,
    markAllComplete: boolean,
  ): Promise<VisitDetail>;

  listTestGroups(): Promise<TestGroup[]>;
  upsertTestGroup(input: unknown): Promise<TestGroup>;
  deleteTestGroup(id: string): Promise<void>;

  listPackages(): Promise<TestPackage[]>;
  upsertPackage(input: unknown): Promise<TestPackage>;
  deletePackage(id: string): Promise<void>;

  listReferers(): Promise<Referer[]>;
  upsertReferer(input: unknown): Promise<Referer>;
  deleteReferer(id: string): Promise<void>;
  getRefererCommissionReport(range: '7d' | '30d' | 'all'): Promise<RefererCommissionRow[]>;

  getDashboardStats(range: 'today' | '7d' | '30d'): Promise<DashboardStats>;
  getAnalytics(range: '7d' | '30d' | 'all'): Promise<AnalyticsSummary>;

  printHtml(html: string, options?: { silent?: boolean }): Promise<{ success: boolean; failureReason?: string }>;
  exportPdf(html: string, suggestedFilename: string): Promise<{ saved: boolean; filePath?: string }>;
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
