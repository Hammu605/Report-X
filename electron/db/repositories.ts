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
  PreviousParamValue,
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
  VisitDetail,
  VisitListRow,
} from '../../src/shared/types';
import { SqliteStore } from './sqliteStore';
import { CatalogueRepo } from './repos/catalogueRepo';
import { PatientsVisitsRepo } from './repos/patientsVisitsRepo';
import { QcAnalyticsBackupRepo } from './repos/qcAnalyticsBackupRepo';
import { SettingsRepo } from './repos/settingsRepo';
import { SyncRepo } from './repos/syncRepo';
import type {
  JsonBackupBundle,
  SaveVisitResultInput,
  UpsertPackageInput,
  UpsertRefererInput,
  UpsertTestGroupInput,
} from './repos/shared';
import { WorkflowRepo } from './repos/workflowRepo';

export type {
  JsonBackupBundle,
  SaveVisitResultInput,
  UpsertPackageInput,
  UpsertRefererInput,
  UpsertTestGroupInput,
};

/**
 * Facade delegating across focused domain repositories while keeping the IPC & test contract stable.
 */
export class LabRepository {
  private readonly settingsRepo: SettingsRepo;
  private readonly catalogueRepo: CatalogueRepo;
  private readonly patientsVisitsRepo: PatientsVisitsRepo;
  private readonly workflowRepo: WorkflowRepo;
  private readonly qcAnalyticsBackupRepo: QcAnalyticsBackupRepo;
  private readonly syncRepo: SyncRepo;

  constructor(store: SqliteStore) {
    this.settingsRepo = new SettingsRepo(store);
    this.catalogueRepo = new CatalogueRepo(store);
    this.patientsVisitsRepo = new PatientsVisitsRepo(store, this.settingsRepo, this.catalogueRepo);
    this.workflowRepo = new WorkflowRepo(store, this.settingsRepo, this.patientsVisitsRepo);
    this.qcAnalyticsBackupRepo = new QcAnalyticsBackupRepo(store, this.catalogueRepo);
    this.syncRepo = new SyncRepo(store, this.settingsRepo);
  }

  getSettings(): LabSettings {
    return this.settingsRepo.getSettings();
  }
  syncSeedCatalogue(): { addedGroups: number; addedPackages: number; totalGroups: number } {
    return this.settingsRepo.syncSeedCatalogue();
  }
  updateSettings(patch: Partial<LabSettings>): LabSettings {
    return this.settingsRepo.updateSettings(patch);
  }

  findReturningByMobileOrQuery(query: string): Patient[] {
    return this.patientsVisitsRepo.findReturningByMobileOrQuery(query);
  }
  searchPatients(query: string): GlobalSearchResult[] {
    return this.patientsVisitsRepo.searchPatients(query);
  }
  listPatients(filters?: { query?: string; fromDate?: string; toDate?: string; status?: string }): VisitListRow[] {
    return this.patientsVisitsRepo.listPatients(filters);
  }
  registerVisit(input: RegisterVisitInput): VisitDetail {
    return this.patientsVisitsRepo.registerVisit(input);
  }
  addBillingItemToVisit(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number; unitPriceOverride?: number },
  ): VisitDetail {
    return this.patientsVisitsRepo.addBillingItemToVisit(visitId, item);
  }
  reorderVisitTests(
    visitId: string,
    visitTestId: string | null,
    direction: 'top' | 'up' | 'down' | 'bottom' | 'reset',
  ): VisitDetail {
    return this.patientsVisitsRepo.reorderVisitTests(visitId, visitTestId, direction);
  }
  removeBillingItemFromVisit(visitId: string, billingItemId: string): VisitDetail {
    return this.patientsVisitsRepo.removeBillingItemFromVisit(visitId, billingItemId);
  }
  updateVisitDiscount(visitId: string, visitDiscount: number): VisitDetail {
    return this.patientsVisitsRepo.updateVisitDiscount(visitId, visitDiscount);
  }
  updateVisitPrintMode(visitId: string, printMode: PrintLayoutMode): VisitDetail {
    return this.patientsVisitsRepo.updateVisitPrintMode(visitId, printMode);
  }
  recordPayment(visitId: string, payment: PaymentInput): VisitDetail {
    return this.patientsVisitsRepo.recordPayment(visitId, payment);
  }
  getPatientDetail(visitId: string): VisitDetail {
    return this.patientsVisitsRepo.getPatientDetail(visitId);
  }
  getPatientPreviousResults(patientId: string, excludeVisitId?: string): Record<string, PreviousParamValue[]> {
    return this.patientsVisitsRepo.getPatientPreviousResults(patientId, excludeVisitId);
  }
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
  ): VisitDetail {
    return this.patientsVisitsRepo.updateVisitDetails(visitId, patch);
  }
  deleteVisit(visitId: string): void {
    this.patientsVisitsRepo.deleteVisit(visitId);
  }

  listSampleQueue(filter?: 'pending' | 'collected' | 'home' | 'all') {
    return this.workflowRepo.listSampleQueue(filter);
  }
  markSamplesCollected(visitTestIds: string[], collectedAt?: string, collectedBy?: string): void {
    this.workflowRepo.markSamplesCollected(visitTestIds, collectedAt, collectedBy);
  }
  listReportsQueue(filter?: 'pending' | 'completed' | 'all') {
    return this.workflowRepo.listReportsQueue(filter);
  }
  saveVisitResults(
    visitId: string,
    updates: SaveVisitResultInput[],
    markAllComplete: boolean,
    reportedAt?: string,
  ): VisitDetail {
    return this.workflowRepo.saveVisitResults(visitId, updates, markAllComplete, reportedAt);
  }
  approveVisitTests(visitId: string, visitTestIds?: string[], approverName?: string): VisitDetail {
    return this.workflowRepo.approveVisitTests(visitId, visitTestIds, approverName);
  }
  unapproveVisitTest(visitId: string, visitTestId: string): VisitDetail {
    return this.workflowRepo.unapproveVisitTest(visitId, visitTestId);
  }
  updateVisitTestPageBreak(visitId: string, visitTestId: string, startOnNewPage: boolean): VisitDetail {
    return this.workflowRepo.updateVisitTestPageBreak(visitId, visitTestId, startOnNewPage);
  }
  listSignRequests(filter?: 'pending' | 'signed' | 'all'): SignRequestRow[] {
    return this.workflowRepo.listSignRequests(filter);
  }
  listBookings(filter?: 'scheduled' | 'collected' | 'completed' | 'all'): BookingRow[] {
    return this.workflowRepo.listBookings(filter);
  }
  listAuditLogs(filters?: { entityId?: string; limit?: number }): AuditLogEntry[] {
    return this.workflowRepo.listAuditLogs(filters);
  }

  listTestCategories(): Array<{ id: string; name: string; sortOrder: number }> {
    return this.catalogueRepo.listTestCategories();
  }
  upsertTestCategory(name: string): { id: string; name: string; sortOrder: number } {
    return this.catalogueRepo.upsertTestCategory(name);
  }
  listQcControls(): QcControl[] {
    return this.qcAnalyticsBackupRepo.listQcControls();
  }
  upsertQcControl(input: {
    id?: string;
    testName: string;
    parameterName: string;
    controlLevel?: string;
    lotNumber?: string;
    unit?: string;
    targetMean: number;
    sd: number;
  }): QcControl {
    return this.qcAnalyticsBackupRepo.upsertQcControl(input);
  }
  recordQcEntry(input: {
    controlId: string;
    measuredValue: number;
    runDate?: string;
    note?: string;
  }): QcEntry {
    return this.qcAnalyticsBackupRepo.recordQcEntry(input);
  }
  listQcEntries(controlId?: string): QcEntry[] {
    return this.qcAnalyticsBackupRepo.listQcEntries(controlId);
  }

  listTestGroups(): TestGroup[] {
    return this.catalogueRepo.listTestGroups();
  }
  upsertTestGroup(input: UpsertTestGroupInput): TestGroup {
    return this.catalogueRepo.upsertTestGroup(input);
  }
  deleteTestGroup(id: string): void {
    this.catalogueRepo.deleteTestGroup(id);
  }
  bulkUpdateTestGroups(
    updates: Array<{ id: string; name: string; nameOnReport?: string; mrp: number; partnerPrice: number; active: boolean }>,
  ): number {
    return this.catalogueRepo.bulkUpdateTestGroups(updates);
  }
  listPackages(): TestPackage[] {
    return this.catalogueRepo.listPackages();
  }
  upsertPackage(input: UpsertPackageInput): TestPackage {
    return this.catalogueRepo.upsertPackage(input);
  }
  deletePackage(id: string): void {
    this.catalogueRepo.deletePackage(id);
  }
  listReferers(): Referer[] {
    return this.catalogueRepo.listReferers();
  }
  listDeletedReferers(): Referer[] {
    return this.catalogueRepo.listDeletedReferers();
  }
  upsertReferer(input: UpsertRefererInput): Referer {
    return this.catalogueRepo.upsertReferer(input);
  }
  deleteReferer(id: string): void {
    this.catalogueRepo.deleteReferer(id);
  }
  restoreReferer(id: string): Referer {
    return this.catalogueRepo.restoreReferer(id);
  }
  purgeRefererPermanently(id: string): Referer | null {
    return this.catalogueRepo.purgeRefererPermanently(id);
  }
  purgeExpiredDeletedReferers(nowMs?: number): Referer[] {
    return this.catalogueRepo.purgeExpiredDeletedReferers(nowMs);
  }
  getRefererCommissionReport(range: '7d' | '30d' | 'all'): RefererCommissionRow[] {
    return this.qcAnalyticsBackupRepo.getRefererCommissionReport(range);
  }

  getDashboardStats(range: 'today' | '7d' | '30d'): DashboardStats {
    return this.qcAnalyticsBackupRepo.getDashboardStats(range);
  }
  getAnalytics(range: '7d' | '30d' | 'all'): AnalyticsSummary {
    return this.qcAnalyticsBackupRepo.getAnalytics(range);
  }
  exportJsonBackup(): JsonBackupBundle {
    return this.qcAnalyticsBackupRepo.exportJsonBackup();
  }
  restoreJsonBackup(bundle: JsonBackupBundle): void {
    this.qcAnalyticsBackupRepo.restoreJsonBackup(bundle);
  }

  listRecentHistory(scope: RecentHistoryScope): string[] {
    return this.syncRepo.listRecentHistory(scope);
  }
  getSyncState(key: string): string | null {
    return this.syncRepo.getSyncState(key);
  }
  setSyncState(key: string, value: string): void {
    this.syncRepo.setSyncState(key, value);
  }
  exportDirtySyncBundle(): SyncBundlePayload {
    return this.syncRepo.exportDirtySyncBundle();
  }
  markSyncBundleClean(targets: SyncBundleCleanTargets): void {
    this.syncRepo.markSyncBundleClean(targets);
  }
  applyRemoteSyncBundle(bundle: Partial<SyncBundlePayload>): { appliedCount: number } {
    return this.syncRepo.applyRemoteSyncBundle(bundle);
  }
  applyGlobalCatalogueTests(tests: SyncBundlePayload['testGroups']): { appliedCount: number } {
    return this.syncRepo.applyGlobalCatalogueTests(tests);
  }
  rotateVisitReportToken(visitId: string): string {
    return this.syncRepo.rotateVisitReportToken(visitId);
  }
}
