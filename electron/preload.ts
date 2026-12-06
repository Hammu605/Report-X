import { contextBridge, ipcRenderer } from 'electron';

const invoke = <T>(channel: string, ...args: unknown[]): Promise<T> =>
  ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('labApi', {
  getRuntimeInfo: () => invoke('lab:getRuntimeInfo'),
  getSettings: () => invoke('lab:getSettings'),
  updateSettings: (patch: unknown) => invoke('lab:updateSettings', patch),

  searchPatients: (query: string) => invoke('lab:searchPatients', query),
  findReturning: (query: string) => invoke('lab:findReturning', query),
  listPatients: (filters?: unknown) => invoke('lab:listPatients', filters),
  getPatientDetail: (visitId: string) => invoke('lab:getPatientDetail', visitId),

  registerVisit: (input: unknown) => invoke('lab:registerVisit', input),
  addBillingItem: (visitId: string, item: unknown) => invoke('lab:addBillingItem', visitId, item),
  removeBillingItem: (visitId: string, billingItemId: string) => invoke('lab:removeBillingItem', visitId, billingItemId),
  updateVisitDiscount: (visitId: string, discount: number) => invoke('lab:updateVisitDiscount', visitId, discount),
  updateVisitPrintMode: (visitId: string, printMode: string) => invoke('lab:updateVisitPrintMode', visitId, printMode),
  recordPayment: (visitId: string, payment: unknown) => invoke('lab:recordPayment', visitId, payment),

  listSampleQueue: (filter?: string) => invoke('lab:listSampleQueue', filter),
  markSamplesCollected: (visitTestIds: string[], collectedAt?: string) =>
    invoke('lab:markSamplesCollected', visitTestIds, collectedAt),
  listReportsQueue: (filter?: string) => invoke('lab:listReportsQueue', filter),
  saveVisitResults: (visitId: string, updates: unknown, markAllComplete: boolean) =>
    invoke('lab:saveVisitResults', visitId, updates, markAllComplete),

  listTestGroups: () => invoke('lab:listTestGroups'),
  upsertTestGroup: (input: unknown) => invoke('lab:upsertTestGroup', input),
  deleteTestGroup: (id: string) => invoke('lab:deleteTestGroup', id),

  listPackages: () => invoke('lab:listPackages'),
  upsertPackage: (input: unknown) => invoke('lab:upsertPackage', input),
  deletePackage: (id: string) => invoke('lab:deletePackage', id),

  listReferers: () => invoke('lab:listReferers'),
  upsertReferer: (input: unknown) => invoke('lab:upsertReferer', input),
  deleteReferer: (id: string) => invoke('lab:deleteReferer', id),
  getRefererCommissionReport: (range: string) => invoke('lab:getRefererCommissionReport', range),

  getDashboardStats: (range: string) => invoke('lab:getDashboardStats', range),
  getAnalytics: (range: string) => invoke('lab:getAnalytics', range),

  printHtml: (html: string, options?: { silent?: boolean }) => invoke('lab:printHtml', html, options),
  exportPdf: (html: string, suggestedFilename: string) => invoke('lab:exportPdf', html, suggestedFilename),
  shareWhatsApp: (mobile: string, message: string, pdfHtml: string, suggestedFilename: string) =>
    invoke('lab:shareWhatsApp', mobile, message, pdfHtml, suggestedFilename),
  pickImageDataUrl: () => invoke('lab:pickImageDataUrl'),
  backupExport: () => invoke('lab:backupExport'),
  backupImport: () => invoke('lab:backupImport'),
});
