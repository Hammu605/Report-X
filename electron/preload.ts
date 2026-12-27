import { contextBridge, ipcRenderer } from 'electron';

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('labApi', {
  getRuntimeInfo: () => invoke('lab:getRuntimeInfo'),
  getDeviceInfo: () => invoke('lab:getDeviceInfo'),
  getServerTimeMs: () => invoke('lab:getServerTimeMs'),
  activateAccountSession: (uid: string) => invoke('lab:activateAccountSession', uid),
  clearAccountSession: () => invoke('lab:clearAccountSession'),
  checkForUpdates: () => invoke('lab:checkForUpdates'),
  downloadAndInstallUpdate: (payload: { downloadUrl: string; fileName: string; version: string }) =>
    invoke('lab:downloadAndInstallUpdate', payload),
  openUpdatesFolder: () => invoke('lab:openUpdatesFolder'),
  onUpdateProgress: (cb: (ev: unknown) => void) => {
    const listener = (_event: unknown, payload: unknown) => cb(payload);
    ipcRenderer.on('lab:updateProgress', listener);
    return () => {
      ipcRenderer.removeListener('lab:updateProgress', listener);
    };
  },
  getSettings: () => invoke('lab:getSettings'),
  updateSettings: (patch: unknown) => invoke('lab:updateSettings', patch),
  listRecentHistory: (scope: string) => invoke('lab:listRecentHistory', scope),
  getSyncState: (key: string) => invoke('lab:getSyncState', key),
  setSyncState: (key: string, value: string) => invoke('lab:setSyncState', key, value),
  exportDirtySyncBundle: () => invoke('lab:exportDirtySyncBundle'),
  markSyncBundleClean: (targets: unknown) => invoke('lab:markSyncBundleClean', targets),
  applyRemoteSyncBundle: (bundle: unknown) => invoke('lab:applyRemoteSyncBundle', bundle),
  applyGlobalCatalogueTests: (tests: unknown) => invoke('lab:applyGlobalCatalogueTests', tests),
  rotateVisitReportToken: (visitId: string) => invoke('lab:rotateVisitReportToken', visitId),
  signInWithGoogle: () => invoke('lab:signInWithGoogle'),

  searchPatients: (query: string) => invoke('lab:searchPatients', query),
  findReturning: (query: string) => invoke('lab:findReturning', query),
  listPatients: (filters?: unknown) => invoke('lab:listPatients', filters),
  getPatientDetail: (visitId: string) => invoke('lab:getPatientDetail', visitId),

  registerVisit: (input: unknown) => invoke('lab:registerVisit', input),
  addBillingItem: (visitId: string, item: unknown) => invoke('lab:addBillingItem', visitId, item),
  removeBillingItem: (visitId: string, billingItemId: string) => invoke('lab:removeBillingItem', visitId, billingItemId),
  updateVisitDiscount: (visitId: string, discount: number) => invoke('lab:updateVisitDiscount', visitId, discount),
  updateVisitPrintMode: (visitId: string, printMode: string) => invoke('lab:updateVisitPrintMode', visitId, printMode),
  updateVisitDetails: (visitId: string, patch: unknown) => invoke('lab:updateVisitDetails', visitId, patch),
  deleteVisit: (visitId: string) => invoke('lab:deleteVisit', visitId),
  recordPayment: (visitId: string, payment: unknown) => invoke('lab:recordPayment', visitId, payment),

  listSampleQueue: (filter?: string) => invoke('lab:listSampleQueue', filter),
  markSamplesCollected: (visitTestIds: string[], collectedAt?: string, collectedBy?: string) =>
    invoke('lab:markSamplesCollected', visitTestIds, collectedAt, collectedBy),
  listReportsQueue: (filter?: string) => invoke('lab:listReportsQueue', filter),
  saveVisitResults: (visitId: string, updates: unknown, markAllComplete: boolean, reportedAt?: string) =>
    invoke('lab:saveVisitResults', visitId, updates, markAllComplete, reportedAt),
  approveVisitTests: (visitId: string, visitTestIds?: string[], approverName?: string) =>
    invoke('lab:approveVisitTests', visitId, visitTestIds, approverName),
  unapproveVisitTest: (visitId: string, visitTestId: string) =>
    invoke('lab:unapproveVisitTest', visitId, visitTestId),
  updateVisitTestPageBreak: (visitId: string, visitTestId: string, startOnNewPage: boolean) =>
    invoke('lab:updateVisitTestPageBreak', visitId, visitTestId, startOnNewPage),
  reorderVisitTests: (visitId: string, visitTestId: string | null, direction: string) =>
    invoke('lab:reorderVisitTests', visitId, visitTestId, direction),
  listSignRequests: (filter?: string) => invoke('lab:listSignRequests', filter),
  listBookings: (filter?: string) => invoke('lab:listBookings', filter),

  listAuditLogs: (filters?: unknown) => invoke('lab:listAuditLogs', filters),

  listTestGroups: () => invoke('lab:listTestGroups'),
  syncSeedCatalogue: () => invoke('lab:syncSeedCatalogue'),
  upsertTestGroup: (input: unknown) => invoke('lab:upsertTestGroup', input),
  deleteTestGroup: (id: string) => invoke('lab:deleteTestGroup', id),
  bulkUpdateTestGroups: (updates: unknown) => invoke('lab:bulkUpdateTestGroups', updates),
  listTestCategories: () => invoke('lab:listTestCategories'),
  upsertTestCategory: (name: string) => invoke('lab:upsertTestCategory', name),

  listPackages: () => invoke('lab:listPackages'),
  upsertPackage: (input: unknown) => invoke('lab:upsertPackage', input),
  deletePackage: (id: string) => invoke('lab:deletePackage', id),

  listReferers: () => invoke('lab:listReferers'),
  listDeletedReferers: () => invoke('lab:listDeletedReferers'),
  upsertReferer: (input: unknown) => invoke('lab:upsertReferer', input),
  deleteReferer: (id: string) => invoke('lab:deleteReferer', id),
  restoreReferer: (id: string) => invoke('lab:restoreReferer', id),
  purgeRefererPermanently: (id: string) => invoke('lab:purgeRefererPermanently', id),
  purgeExpiredDeletedReferers: () => invoke('lab:purgeExpiredDeletedReferers'),
  getRefererCommissionReport: (range: string) => invoke('lab:getRefererCommissionReport', range),

  listQcControls: () => invoke('lab:listQcControls'),
  upsertQcControl: (input: unknown) => invoke('lab:upsertQcControl', input),
  recordQcEntry: (input: unknown) => invoke('lab:recordQcEntry', input),
  listQcEntries: (controlId?: string) => invoke('lab:listQcEntries', controlId),

  getDashboardStats: (range: string) => invoke('lab:getDashboardStats', range),
  getAnalytics: (range: string) => invoke('lab:getAnalytics', range),

  printHtml: (html: string, options?: { silent?: boolean }) => invoke('lab:printHtml', html, options),
  exportPdf: (html: string, suggestedFilename: string) => invoke('lab:exportPdf', html, suggestedFilename),
  batchExportPdfs: (items: Array<{ html: string; filename: string }>) =>
    invoke('lab:batchExportPdfs', items),
  shareWhatsApp: (mobile: string, message: string, pdfHtml: string, suggestedFilename: string) =>
    invoke('lab:shareWhatsApp', mobile, message, pdfHtml, suggestedFilename),
  pickImageDataUrl: () => invoke('lab:pickImageDataUrl'),
  pickLetterheadFiles: () => invoke('lab:pickLetterheadFiles'),
  getPatientPreviousResults: (patientId: string, excludeVisitId?: string) =>
    invoke('lab:getPatientPreviousResults', patientId, excludeVisitId),
  backupExport: () => invoke('lab:backupExport'),
  backupImport: () => invoke('lab:backupImport'),
});
