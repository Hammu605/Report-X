import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, screen, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AccountSessionManager } from './accountSession';
import { resolveDataDirectory } from './dataPath';
import { fetchTrustedServerTimeMs, getDeviceInfo } from './machineId';
import type { JsonBackupBundle, LabRepository } from './db/repositories';
import type { SqliteStore } from './db/sqliteStore';
import { signInWithGoogleDesktop } from './firebaseAuthBridge';
import { resolveBatchPdfTargets, sanitizePdfFilename } from './pdfHelpers';
import { writeTempHtmlFile } from './tempPrintFile';
import {
  checkForAppUpdates,
  cleanupStaleUpdateFiles,
  downloadAndInstallUpdate,
  isRunningPortableExe,
  openUpdatesDownloadDir,
} from './updater';

app.commandLine.appendSwitch('start-maximized');

let mainWindow: BrowserWindow | null = null;
let sessionManager: AccountSessionManager | null = null;
let runtimeInfo = { isPortable: false, dataDir: '', version: app.getVersion() };

async function withHiddenPrintWindow<T>(html: string, fn: (win: BrowserWindow) => Promise<T>): Promise<T> {
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  const tmpHtmlPath = writeTempHtmlFile(html, app.getPath('temp'));
  try {
    await printWin.loadFile(tmpHtmlPath);
    return await fn(printWin);
  } finally {
    try {
      if (fs.existsSync(tmpHtmlPath)) fs.unlinkSync(tmpHtmlPath);
    } catch {
      // ignore temp cleanup failure
    }
    if (!printWin.isDestroyed()) {
      printWin.close();
    }
  }
}

async function generatePdfBuffer(html: string): Promise<Buffer> {
  return withHiddenPrintWindow(html, async (win) => {
    return win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      scale: 1,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
  });
}

function registerIpcHandlers(): void {
  const getMgr = (): AccountSessionManager => {
    if (!sessionManager) throw new Error('Account session manager not initialized.');
    return sessionManager;
  };
  const getRepo = (): LabRepository => getMgr().getRepo();
  const getStore = (): SqliteStore => getMgr().getStore();

  ipcMain.handle('lab:getRuntimeInfo', () => runtimeInfo);
  ipcMain.handle('lab:getDeviceInfo', () => getDeviceInfo());
  ipcMain.handle('lab:getServerTimeMs', () => fetchTrustedServerTimeMs());
  ipcMain.handle('lab:checkForUpdates', () => checkForAppUpdates());
  ipcMain.handle(
    'lab:downloadAndInstallUpdate',
    (_e, payload: { downloadUrl: string; fileName: string; version: string }) =>
      downloadAndInstallUpdate(mainWindow, payload),
  );
  ipcMain.handle('lab:openUpdatesFolder', () => openUpdatesDownloadDir());
  ipcMain.handle('lab:activateAccountSession', (_e, uid: string) =>
    getMgr().activateSession(uid),
  );
  ipcMain.handle('lab:clearAccountSession', () => {
    getMgr().clearSession();
  });
  ipcMain.handle('lab:getSettings', () => getRepo().getSettings());
  ipcMain.handle('lab:updateSettings', (_e, patch) => getRepo().updateSettings(patch));
  ipcMain.handle('lab:listRecentHistory', (_e, scope) => getRepo().listRecentHistory(scope));
  ipcMain.handle('lab:getSyncState', (_e, key: string) => getRepo().getSyncState(key));
  ipcMain.handle('lab:setSyncState', (_e, key: string, value: string) => getRepo().setSyncState(key, value));
  ipcMain.handle('lab:exportDirtySyncBundle', () => getRepo().exportDirtySyncBundle());
  ipcMain.handle('lab:markSyncBundleClean', (_e, targets) => getRepo().markSyncBundleClean(targets));
  ipcMain.handle('lab:applyRemoteSyncBundle', (_e, bundle) => getRepo().applyRemoteSyncBundle(bundle));
  ipcMain.handle('lab:applyGlobalCatalogueTests', (_e, tests) => getRepo().applyGlobalCatalogueTests(tests));
  ipcMain.handle('lab:rotateVisitReportToken', (_e, visitId: string) =>
    getRepo().rotateVisitReportToken(visitId),
  );
  ipcMain.handle('lab:signInWithGoogle', () => signInWithGoogleDesktop());

  ipcMain.handle('lab:searchPatients', (_e, query: string) => getRepo().searchPatients(query));
  ipcMain.handle('lab:findReturning', (_e, query: string) => getRepo().findReturningByMobileOrQuery(query));
  ipcMain.handle('lab:listPatients', (_e, filters) => getRepo().listPatients(filters));
  ipcMain.handle('lab:getPatientDetail', (_e, visitId: string) => getRepo().getPatientDetail(visitId));
  ipcMain.handle('lab:getPatientPreviousResults', (_e, patientId: string, excludeVisitId?: string) =>
    getRepo().getPatientPreviousResults(patientId, excludeVisitId),
  );

  ipcMain.handle('lab:registerVisit', (_e, input) => getRepo().registerVisit(input));
  ipcMain.handle('lab:addBillingItem', (_e, visitId: string, item) => getRepo().addBillingItemToVisit(visitId, item));
  ipcMain.handle('lab:removeBillingItem', (_e, visitId: string, billingItemId: string) =>
    getRepo().removeBillingItemFromVisit(visitId, billingItemId),
  );
  ipcMain.handle('lab:updateVisitDiscount', (_e, visitId: string, discount: number) =>
    getRepo().updateVisitDiscount(visitId, discount),
  );
  ipcMain.handle('lab:updateVisitPrintMode', (_e, visitId: string, printMode) =>
    getRepo().updateVisitPrintMode(visitId, printMode),
  );
  ipcMain.handle('lab:updateVisitDetails', (_e, visitId: string, patch) =>
    getRepo().updateVisitDetails(visitId, patch),
  );
  ipcMain.handle('lab:deleteVisit', (_e, visitId: string) => getRepo().deleteVisit(visitId));
  ipcMain.handle('lab:recordPayment', (_e, visitId: string, payment) => getRepo().recordPayment(visitId, payment));

  ipcMain.handle('lab:listSampleQueue', (_e, filter) => getRepo().listSampleQueue(filter));
  ipcMain.handle('lab:markSamplesCollected', (_e, ids: string[], at?: string, collectedBy?: string) =>
    getRepo().markSamplesCollected(ids, at, collectedBy),
  );
  ipcMain.handle('lab:listReportsQueue', (_e, filter) => getRepo().listReportsQueue(filter));
  ipcMain.handle(
    'lab:saveVisitResults',
    (_e, visitId: string, updates, markAllComplete: boolean, reportedAt?: string) =>
      getRepo().saveVisitResults(visitId, updates, markAllComplete, reportedAt),
  );
  ipcMain.handle('lab:approveVisitTests', (_e, visitId: string, visitTestIds?: string[], approverName?: string) =>
    getRepo().approveVisitTests(visitId, visitTestIds, approverName),
  );
  ipcMain.handle('lab:unapproveVisitTest', (_e, visitId: string, visitTestId: string) =>
    getRepo().unapproveVisitTest(visitId, visitTestId),
  );
  ipcMain.handle('lab:updateVisitTestPageBreak', (_e, visitId: string, visitTestId: string, startOnNewPage: boolean) =>
    getRepo().updateVisitTestPageBreak(visitId, visitTestId, startOnNewPage),
  );
  ipcMain.handle(
    'lab:reorderVisitTests',
    (_e, visitId: string, visitTestId: string | null, direction: 'top' | 'up' | 'down' | 'bottom' | 'reset') =>
      getRepo().reorderVisitTests(visitId, visitTestId, direction),
  );
  ipcMain.handle('lab:listSignRequests', (_e, filter?: 'pending' | 'signed' | 'all') =>
    getRepo().listSignRequests(filter),
  );
  ipcMain.handle('lab:listBookings', (_e, filter?: 'scheduled' | 'collected' | 'completed' | 'all') =>
    getRepo().listBookings(filter),
  );

  ipcMain.handle('lab:listAuditLogs', (_e, filters) => getRepo().listAuditLogs(filters));

  ipcMain.handle('lab:listTestGroups', () => getRepo().listTestGroups());
  ipcMain.handle('lab:syncSeedCatalogue', () => getRepo().syncSeedCatalogue());
  ipcMain.handle('lab:upsertTestGroup', (_e, input) => getRepo().upsertTestGroup(input));
  ipcMain.handle('lab:deleteTestGroup', (_e, id: string) => getRepo().deleteTestGroup(id));
  ipcMain.handle('lab:bulkUpdateTestGroups', (_e, updates) => getRepo().bulkUpdateTestGroups(updates));
  ipcMain.handle('lab:listTestCategories', () => getRepo().listTestCategories());
  ipcMain.handle('lab:upsertTestCategory', (_e, name: string) => getRepo().upsertTestCategory(name));

  ipcMain.handle('lab:listPackages', () => getRepo().listPackages());
  ipcMain.handle('lab:upsertPackage', (_e, input) => getRepo().upsertPackage(input));
  ipcMain.handle('lab:deletePackage', (_e, id: string) => getRepo().deletePackage(id));

  ipcMain.handle('lab:listReferers', () => getRepo().listReferers());
  ipcMain.handle('lab:listDeletedReferers', () => getRepo().listDeletedReferers());
  ipcMain.handle('lab:upsertReferer', (_e, input) => getRepo().upsertReferer(input));
  ipcMain.handle('lab:deleteReferer', (_e, id: string) => getRepo().deleteReferer(id));
  ipcMain.handle('lab:restoreReferer', (_e, id: string) => getRepo().restoreReferer(id));
  ipcMain.handle('lab:purgeRefererPermanently', (_e, id: string) => getRepo().purgeRefererPermanently(id));
  ipcMain.handle('lab:purgeExpiredDeletedReferers', () => getRepo().purgeExpiredDeletedReferers());
  ipcMain.handle('lab:getRefererCommissionReport', (_e, range) => getRepo().getRefererCommissionReport(range));

  ipcMain.handle('lab:listQcControls', () => getRepo().listQcControls());
  ipcMain.handle('lab:upsertQcControl', (_e, input) => getRepo().upsertQcControl(input));
  ipcMain.handle('lab:recordQcEntry', (_e, input) => getRepo().recordQcEntry(input));
  ipcMain.handle('lab:listQcEntries', (_e, controlId?: string) => getRepo().listQcEntries(controlId));

  ipcMain.handle('lab:getDashboardStats', (_e, range) => getRepo().getDashboardStats(range));
  ipcMain.handle('lab:getAnalytics', (_e, range) => getRepo().getAnalytics(range));

  ipcMain.handle('lab:printHtml', async (_e, html: string, options?: { silent?: boolean }) => {
    return withHiddenPrintWindow(html, (win) => {
      return new Promise<{ success: boolean; failureReason?: string }>((resolve) => {
        win.webContents.print(
          {
            silent: Boolean(options?.silent),
            printBackground: true,
            color: true,
            scaleFactor: 100,
            margins: { marginType: 'none' },
          },
          (success, failureReason) => resolve({ success, failureReason }),
        );
      });
    });
  });

  ipcMain.handle('lab:exportPdf', async (_e, html: string, suggestedFilename: string) => {
    const defaultDir = path.join(app.getPath('documents'), 'Report-X-PDFs');
    fs.mkdirSync(defaultDir, { recursive: true });
    const safeName = sanitizePdfFilename(suggestedFilename);
    const res = await dialog.showSaveDialog({
      title: 'Save PDF Report / Receipt',
      defaultPath: path.join(defaultDir, safeName),
      filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    const buf = await generatePdfBuffer(html);
    fs.writeFileSync(res.filePath, buf);
    shell.showItemInFolder(res.filePath);
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle('lab:batchExportPdfs', async (_e, items: Array<{ html: string; filename: string }>) => {
    if (!Array.isArray(items) || items.length === 0) {
      return { saved: false, count: 0, filePaths: [] };
    }
    const defaultDir = path.join(app.getPath('documents'), 'Report-X-PDFs');
    fs.mkdirSync(defaultDir, { recursive: true });
    const res = await dialog.showOpenDialog({
      title: `Select Folder to Export ${items.length} PDF(s)`,
      defaultPath: defaultDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { saved: false, count: 0, filePaths: [] };
    }
    const chosenDir = res.filePaths[0];
    const targets = resolveBatchPdfTargets(chosenDir, items);
    const filePaths: string[] = [];
    for (const target of targets) {
      const buf = await generatePdfBuffer(target.html);
      fs.writeFileSync(target.filePath, buf);
      filePaths.push(target.filePath);
    }
    await shell.openPath(chosenDir);
    return { saved: true, dirPath: chosenDir, count: filePaths.length, filePaths };
  });

  ipcMain.handle(
    'lab:shareWhatsApp',
    async (_e, mobile: string, message: string, pdfHtml: string, suggestedFilename: string) => {
      const pdfDir = path.join(app.getPath('documents'), 'Report-X-PDFs');
      fs.mkdirSync(pdfDir, { recursive: true });
      const pdfPath = path.join(pdfDir, sanitizePdfFilename(suggestedFilename));
      const buf = await generatePdfBuffer(pdfHtml);
      fs.writeFileSync(pdfPath, buf);
      shell.showItemInFolder(pdfPath);

      const digits = mobile.replace(/\D/g, '');
      const normalized = digits.length === 10 ? `91${digits}` : digits;
      const url = normalized
        ? `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      await shell.openExternal(url);
      return { pdfPath, url };
    },
  );

  function compressImageFileToDataUrl(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase().slice(1);
    const raw = fs.readFileSync(filePath);
    if (ext === 'svg') {
      return `data:image/svg+xml;base64,${raw.toString('base64')}`;
    }
    // Compress large PNG/JPG/WebP assets cleanly so settings & QR reports stay well below Firestore's 1 MiB limit
    if (raw.byteLength > 200 * 1024) {
      const img = nativeImage.createFromBuffer(raw);
      if (!img.isEmpty()) {
        const { width } = img.getSize();
        const resized = width > 1400 ? img.resize({ width: 1400 }) : img;
        if (ext === 'png') {
          const pngBuf = resized.toPNG();
          if (pngBuf.byteLength <= 350 * 1024) {
            return `data:image/png;base64,${pngBuf.toString('base64')}`;
          }
        }
        const jpgBuf = resized.toJPEG(82);
        return `data:image/jpeg;base64,${jpgBuf.toString('base64')}`;
      }
    }
    const mime = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    return `data:${mime};base64,${raw.toString('base64')}`;
  }

  ipcMain.handle('lab:pickImageDataUrl', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return compressImageFileToDataUrl(res.filePaths[0]);
  });

  ipcMain.handle('lab:pickLetterheadFiles', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Select Partner Letterhead Image(s) or PDF',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Letterheads (Images & PDF)', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'pdf'] },
        { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg'] },
        { name: 'PDF Documents', extensions: ['pdf'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return [];
    const now = new Date().toISOString();
    return res.filePaths.map((filePath) => {
      const ext = path.extname(filePath).toLowerCase().slice(1);
      const name = path.basename(filePath);
      const stat = fs.statSync(filePath);
      if (ext === 'pdf') {
        const rawPdf = fs.readFileSync(filePath);
        return {
          id: randomUUID(),
          name,
          mimeType: 'application/pdf',
          dataUrl:
            rawPdf.byteLength <= 15 * 1024 * 1024
              ? `data:application/pdf;base64,${rawPdf.toString('base64')}`
              : '',
          sizeBytes: stat.size,
          addedAt: now,
        };
      }
      return {
        id: randomUUID(),
        name,
        mimeType: ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : `image/${ext}`,
        dataUrl: compressImageFileToDataUrl(filePath),
        sizeBytes: stat.size,
        addedAt: now,
      };
    });
  });

  ipcMain.handle('lab:backupExport', async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const res = await dialog.showSaveDialog({
      title: 'Export Report-X Backup',
      defaultPath: path.join(app.getPath('documents'), `Report-X-Backup-${stamp}.json`),
      filters: [
        { name: 'Report-X JSON Backup', extensions: ['json'] },
        { name: 'SQLite Database', extensions: ['db'] },
      ],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    if (res.filePath.toLowerCase().endsWith('.db')) {
      fs.writeFileSync(res.filePath, Buffer.from(getStore().exportBuffer()));
    } else {
      const bundle = getRepo().exportJsonBackup();
      fs.writeFileSync(res.filePath, JSON.stringify(bundle, null, 2), 'utf8');
    }
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle('lab:backupImport', async () => {
    const res = await dialog.showOpenDialog({
      title: 'Restore Report-X Backup',
      properties: ['openFile'],
      filters: [
        { name: 'Report-X Backups', extensions: ['json', 'db'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return { restored: false };
    const file = res.filePaths[0];
    if (file.toLowerCase().endsWith('.db')) {
      getStore().importBuffer(fs.readFileSync(file));
    } else {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as JsonBackupBundle;
      getRepo().restoreJsonBackup(parsed);
    }
    return { restored: true, filePath: file };
  });
}

function createWindow(): void {
  const area = screen.getPrimaryDisplay().workAreaSize;
  mainWindow = new BrowserWindow({
    width: Math.min(1366, area.width),
    height: Math.min(820, area.height),
    minWidth: Math.min(860, area.width),
    minHeight: Math.min(560, area.height),
    show: false,
    title: 'Report-X — Pathology Lab Management',
    backgroundColor: '#f8fafc',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.maximize();
    mainWindow?.show();
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    if (errorCode === -3) return; // ERR_ABORTED
    dialog.showErrorBox(
      'Report-X Display Error',
      `Failed to load Report-X interface (${errorCode}): ${errorDescription}`,
    );
    mainWindow?.show();
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    dialog.showErrorBox(
      'Report-X Renderer Stopped',
      `The display process stopped unexpectedly (${details.reason}). Please reopen Report-X.`,
    );
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  const fileSubmenu: Electron.MenuItemConstructorOptions[] = [
    { role: 'reload' },
    ...(!app.isPackaged ? [{ role: 'toggleDevTools' as const }] : []),
    { type: 'separator' },
    { role: 'quit', label: 'Exit Report-X' },
  ];

  const menu = Menu.buildFromTemplate([
    {
      label: 'File',
      submenu: fileSubmenu,
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
  ]);
  Menu.setApplicationMenu(menu);
}

app.whenReady().then(async () => {
  try {
    cleanupStaleUpdateFiles();
    const resolved = resolveDataDirectory(process.env, app.getPath('userData'));
    runtimeInfo = {
      dataDir: resolved.dataDir,
      isPortable: isRunningPortableExe() || resolved.isPortable,
      version: app.getVersion(),
    };

    sessionManager = new AccountSessionManager(resolved.dataDir);

    registerIpcHandlers();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  } catch (err) {
    dialog.showErrorBox(
      'Report-X Startup Error',
      err instanceof Error ? err.message : String(err),
    );
    app.quit();
  }
});

app.on('before-quit', () => {
  sessionManager?.clearSession();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    sessionManager?.clearSession();
    app.quit();
  }
});
