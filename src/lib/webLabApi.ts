import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { LabRepository, type JsonBackupBundle, type UpsertPackageInput, type UpsertRefererInput, type UpsertTestGroupInput } from '../../electron/db/repositories';
import type { SqliteStore } from '../../electron/db/sqliteStore';
import { QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import type { PartnerLetterheadFile } from '../shared/types';
import { setWebLabApi, type LabApiBridge } from './api';
import { getFirebaseServices } from './firebaseSync';
import { WebSqliteStore } from './webSqliteStore';

const WEB_DEVICE_KEY = 'rx_web_device_id_v1';

let activeUid: string | null = null;
let activeStore: WebSqliteStore | null = null;
let activeRepo: LabRepository | null = null;

function requireRepo(): LabRepository {
  if (!activeRepo) {
    throw new Error('Please sign in first to initialize your cloud workspace.');
  }
  return activeRepo;
}

async function computeWebDeviceInfo(): Promise<{ deviceHash: string; deviceLabel: string }> {
  let rawId = '';
  try {
    rawId = localStorage.getItem(WEB_DEVICE_KEY) || '';
    if (!rawId) {
      rawId = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(WEB_DEVICE_KEY, rawId);
    }
  } catch {
    rawId = 'ephemeral-web-browser';
  }
  const encoded = new TextEncoder().encode(`reportx-web:${rawId}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { deviceHash: hash, deviceLabel: 'Web Browser' };
}

function printHtmlViaHiddenIframe(html: string): Promise<{ success: boolean; failureReason?: string }> {
  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        resolve({ success: true });
      } catch (err) {
        resolve({ success: false, failureReason: err instanceof Error ? err.message : 'Print failed' });
      } finally {
        setTimeout(() => iframe.remove(), 60_000);
      }
    };
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}

function pickFiles(accept: string, multiple = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    input.onchange = () => {
      const files = input.files ? Array.from(input.files) : [];
      input.remove();
      resolve(files);
    };
    input.oncancel = () => {
      input.remove();
      resolve([]);
    };
    document.body.appendChild(input);
    input.click();
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function buildWebLabApi(): LabApiBridge {
  return {
    async getRuntimeInfo() {
      return {
        isPortable: false,
        dataDir: 'Browser Cloud Storage (IndexedDB + Firestore)',
        version: '1.9.2',
      };
    },
    async getDeviceInfo() {
      return computeWebDeviceInfo();
    },
    async getServerTimeMs() {
      try {
        const res = await fetch(`${QR_PORTAL_BASE_URL}/auth?ping=${Date.now()}`, {
          method: 'HEAD',
          cache: 'no-store',
        });
        const dateHdr = res.headers.get('date');
        if (dateHdr) {
          const ms = Date.parse(dateHdr);
          if (!Number.isNaN(ms) && ms > 1_700_000_000_000) return ms;
        }
      } catch {
        // ignore offline
      }
      return null;
    },
    async activateAccountSession(uid: string) {
      if (activeUid === uid && activeRepo) {
        return { uid, dbPath: `indexeddb://report-x-web-db/${uid}`, migratedLegacy: false };
      }
      if (activeStore) {
        activeStore.close();
        activeStore = null;
        activeRepo = null;
      }
      activeStore = await WebSqliteStore.openForAccount(uid);
      activeRepo = new LabRepository(activeStore as unknown as SqliteStore);
      activeUid = uid;
      return { uid, dbPath: `indexeddb://report-x-web-db/${uid}`, migratedLegacy: false };
    },
    async clearAccountSession() {
      if (activeStore) {
        activeStore.close();
      }
      activeStore = null;
      activeRepo = null;
      activeUid = null;
    },
    async checkForUpdates() {
      return {
        updateAvailable: false,
        currentVersion: '1.9.2',
        latestVersion: '1.9.2',
        releaseNotes: '',
        releaseUrl: 'https://github.com/Hammu605/Report-X/releases/latest',
        downloadUrl: '',
        fileName: '',
        fileSizeBytes: 0,
      };
    },
    async downloadAndInstallUpdate() {
      return {
        started: false,
        message: 'You are on the live Report-X Web App — always up to date!',
      };
    },
    async openUpdatesFolder() {
      return '';
    },
    onUpdateProgress() {
      return () => undefined;
    },
    async signInWithGoogle() {
      const { auth } = getFirebaseServices();
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      const idToken = cred?.idToken;
      if (!idToken) {
        throw new Error('Google Sign-In did not return an ID token.');
      }
      return {
        idToken,
        email: result.user.email || '',
        displayName: result.user.displayName || '',
      };
    },

    async getSettings() {
      return requireRepo().getSettings();
    },
    async updateSettings(patch) {
      return requireRepo().updateSettings(patch);
    },
    async listRecentHistory(scope) {
      return requireRepo().listRecentHistory(scope);
    },
    async getSyncState(key) {
      return requireRepo().getSyncState(key);
    },
    async setSyncState(key, value) {
      requireRepo().setSyncState(key, value);
    },
    async exportDirtySyncBundle() {
      return requireRepo().exportDirtySyncBundle();
    },
    async markSyncBundleClean(targets) {
      requireRepo().markSyncBundleClean(targets);
    },
    async applyRemoteSyncBundle(bundle) {
      return requireRepo().applyRemoteSyncBundle(bundle);
    },
    async applyGlobalCatalogueTests(tests) {
      return requireRepo().applyGlobalCatalogueTests(tests);
    },
    async rotateVisitReportToken(visitId) {
      return requireRepo().rotateVisitReportToken(visitId);
    },

    async searchPatients(query) {
      return requireRepo().searchPatients(query);
    },
    async findReturning(query) {
      return requireRepo().findReturningByMobileOrQuery(query);
    },
    async listPatients(filters) {
      return requireRepo().listPatients(filters);
    },
    async getPatientDetail(visitId) {
      return requireRepo().getPatientDetail(visitId);
    },

    async registerVisit(input) {
      return requireRepo().registerVisit(input);
    },
    async addBillingItem(visitId, item) {
      return requireRepo().addBillingItemToVisit(visitId, item);
    },
    async removeBillingItem(visitId, billingItemId) {
      return requireRepo().removeBillingItemFromVisit(visitId, billingItemId);
    },
    async updateVisitDiscount(visitId, discount) {
      return requireRepo().updateVisitDiscount(visitId, discount);
    },
    async updateVisitPrintMode(visitId, printMode) {
      return requireRepo().updateVisitPrintMode(visitId, printMode);
    },
    async updateVisitDetails(visitId, patch) {
      return requireRepo().updateVisitDetails(visitId, patch);
    },
    async deleteVisit(visitId) {
      requireRepo().deleteVisit(visitId);
    },
    async recordPayment(visitId, payment) {
      return requireRepo().recordPayment(visitId, payment);
    },

    async listSampleQueue(filter) {
      return requireRepo().listSampleQueue(filter);
    },
    async markSamplesCollected(visitTestIds, collectedAt, collectedBy) {
      requireRepo().markSamplesCollected(visitTestIds, collectedAt, collectedBy);
    },
    async listReportsQueue(filter) {
      return requireRepo().listReportsQueue(filter);
    },
    async saveVisitResults(visitId, updates, markAllComplete, reportedAt) {
      return requireRepo().saveVisitResults(visitId, updates, markAllComplete, reportedAt);
    },
    async approveVisitTests(visitId, visitTestIds, approverName) {
      return requireRepo().approveVisitTests(visitId, visitTestIds, approverName);
    },
    async unapproveVisitTest(visitId, visitTestId) {
      return requireRepo().unapproveVisitTest(visitId, visitTestId);
    },
    async updateVisitTestPageBreak(visitId, visitTestId, startOnNewPage) {
      return requireRepo().updateVisitTestPageBreak(visitId, visitTestId, startOnNewPage);
    },
    async reorderVisitTests(visitId, visitTestId, direction) {
      return requireRepo().reorderVisitTests(visitId, visitTestId, direction);
    },
    async listSignRequests(filter) {
      return requireRepo().listSignRequests(filter);
    },
    async listBookings(filter) {
      return requireRepo().listBookings(filter);
    },
    async listAuditLogs(filters) {
      return requireRepo().listAuditLogs(filters);
    },

    async listTestGroups() {
      return requireRepo().listTestGroups();
    },
    async syncSeedCatalogue() {
      return requireRepo().syncSeedCatalogue();
    },
    async upsertTestGroup(input) {
      return requireRepo().upsertTestGroup(input as UpsertTestGroupInput);
    },
    async deleteTestGroup(id) {
      requireRepo().deleteTestGroup(id);
    },
    async bulkUpdateTestGroups(updates) {
      return requireRepo().bulkUpdateTestGroups(updates);
    },
    async listTestCategories() {
      return requireRepo().listTestCategories();
    },
    async upsertTestCategory(name) {
      return requireRepo().upsertTestCategory(name);
    },

    async listPackages() {
      return requireRepo().listPackages();
    },
    async upsertPackage(input) {
      return requireRepo().upsertPackage(input as UpsertPackageInput);
    },
    async deletePackage(id) {
      requireRepo().deletePackage(id);
    },

    async listReferers() {
      return requireRepo().listReferers();
    },
    async listDeletedReferers() {
      return requireRepo().listDeletedReferers();
    },
    async upsertReferer(input) {
      return requireRepo().upsertReferer(input as UpsertRefererInput);
    },
    async deleteReferer(id) {
      requireRepo().deleteReferer(id);
    },
    async restoreReferer(id) {
      return requireRepo().restoreReferer(id);
    },
    async purgeRefererPermanently(id) {
      return requireRepo().purgeRefererPermanently(id);
    },
    async purgeExpiredDeletedReferers() {
      return requireRepo().purgeExpiredDeletedReferers();
    },
    async getRefererCommissionReport(range) {
      return requireRepo().getRefererCommissionReport(range);
    },

    async listQcControls() {
      return requireRepo().listQcControls();
    },
    async upsertQcControl(input) {
      return requireRepo().upsertQcControl(input);
    },
    async recordQcEntry(input) {
      return requireRepo().recordQcEntry(input);
    },
    async listQcEntries(controlId) {
      return requireRepo().listQcEntries(controlId);
    },

    async getDashboardStats(range) {
      return requireRepo().getDashboardStats(range);
    },
    async getAnalytics(range) {
      return requireRepo().getAnalytics(range);
    },

    async printHtml(html) {
      return printHtmlViaHiddenIframe(html);
    },
    async exportPdf(html, suggestedFilename) {
      await printHtmlViaHiddenIframe(html);
      return { saved: true, filePath: `${suggestedFilename} (browser Save as PDF)` };
    },
    async batchExportPdfs(items) {
      const merged = items
        .map(
          (it, idx) =>
            `<div style="${idx > 0 ? 'page-break-before:always;break-before:page;' : ''}">${it.html}</div>`,
        )
        .join('');
      await printHtmlViaHiddenIframe(merged);
      return { saved: true, count: items.length, filePaths: items.map((i) => i.filename) };
    },
    async shareWhatsApp(mobile, message, _pdfHtml, suggestedFilename) {
      const normalized = mobile.replace(/\D/g, '');
      const url = normalized
        ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      return { pdfPath: suggestedFilename, url };
    },
    async pickImageDataUrl() {
      const files = await pickFiles('image/*', false);
      if (files.length === 0) return null;
      return fileToDataUrl(files[0]);
    },
    async pickLetterheadFiles() {
      const files = await pickFiles('image/*,application/pdf,.pdf', true);
      const out: PartnerLetterheadFile[] = [];
      for (const f of files) {
        const dataUrl = await fileToDataUrl(f);
        out.push({
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          name: f.name,
          mimeType: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/png'),
          dataUrl,
          addedAt: new Date().toISOString(),
        });
      }
      return out;
    },
    async getPatientPreviousResults(patientId, excludeVisitId) {
      return requireRepo().getPatientPreviousResults(patientId, excludeVisitId);
    },
    async backupExport() {
      const bundle = requireRepo().exportJsonBackup();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const day = new Date().toISOString().slice(0, 10);
      const filename = `report-x-backup-${day}.json`;
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return { saved: true, filePath: filename };
    },
    async backupImport() {
      const files = await pickFiles('application/json,.json', false);
      if (files.length === 0) return { restored: false };
      const text = await files[0].text();
      const parsed = JSON.parse(text) as JsonBackupBundle;
      requireRepo().restoreJsonBackup(parsed);
      return { restored: true, filePath: files[0].name };
    },
  };
}

let registered = false;

export function registerWebLabApi(): void {
  if (registered) return;
  registered = true;
  setWebLabApi(buildWebLabApi());
}
