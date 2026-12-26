import { useState } from 'react';
import { Download, FolderOpen, HardDrive, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { labApi } from '../../lib/api';
import type { AuditLogEntry, LabSettings, UpdateCheckResult, UpdateProgressEvent } from '../../shared/types';

interface BackupUpdatesAuditSectionProps {
  tab: 'updates-backup' | 'audit';
  runtimeInfo: { isPortable: boolean; version: string };
  auditLogs: AuditLogEntry[];
  updateInfo?: UpdateCheckResult | null;
  updateProgress?: UpdateProgressEvent | null;
  onCheckUpdates?: () => Promise<UpdateCheckResult>;
  onInstallUpdate?: () => void;
  onBackupRestored: (freshSettings: LabSettings, freshLogs: AuditLogEntry[]) => void;
  onToast: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function BackupUpdatesAuditSection({
  tab,
  runtimeInfo,
  auditLogs,
  updateInfo,
  updateProgress,
  onCheckUpdates,
  onInstallUpdate,
  onBackupRestored,
  onToast,
  onError,
}: BackupUpdatesAuditSectionProps) {
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  if (tab === 'updates-backup') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">App Updates &amp; Offline Backups</h2>
              <p className="text-xs text-slate-500">
                Installed build: <strong>v{runtimeInfo.version}</strong> ({runtimeInfo.isPortable ? 'Portable .exe' : 'Setup Installer'})
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={async () => {
              onError(null);
              setCheckingUpdate(true);
              try {
                const res = onCheckUpdates ? await onCheckUpdates() : await labApi.checkForUpdates();
                if (res.updateAvailable) {
                  onToast(`New update v${res.latestVersion} available! Click Install & Restart.`);
                } else {
                  onToast(`You are on the latest version (v${res.currentVersion}).`);
                }
              } catch (e) {
                onError(e instanceof Error ? e.message : 'Failed to check updates');
              } finally {
                setCheckingUpdate(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-blue-200 bg-blue-50 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-100 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            {checkingUpdate ? 'Checking...' : 'Check for Updates'}
          </button>

          {updateInfo?.updateAvailable && updateInfo.downloadUrl && onInstallUpdate && (
            <button
              type="button"
              disabled={updateProgress?.status === 'downloading' || updateProgress?.status === 'installing'}
              onClick={onInstallUpdate}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {updateProgress?.status === 'downloading' || updateProgress?.status === 'installing'
                ? updateProgress.message
                : `Install v${updateInfo.latestVersion} & Restart`}
            </button>
          )}

          <button
            type="button"
            onClick={() => labApi.openUpdatesFolder().catch(() => undefined)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-50"
          >
            <FolderOpen className="w-3.5 h-3.5" /> Updates Folder
          </button>

          <button
            type="button"
            onClick={async () => {
              onError(null);
              try {
                const res = await labApi.backupExport();
                if (res.saved) onToast(`Backup exported to ${res.filePath}`);
              } catch (e) {
                onError(e instanceof Error ? e.message : 'Backup export failed');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Backup (.json / .db)
          </button>

          <button
            type="button"
            onClick={async () => {
              onError(null);
              try {
                const res = await labApi.backupImport();
                if (res.restored) {
                  const [fresh, logs] = await Promise.all([
                    labApi.getSettings(),
                    labApi.listAuditLogs({ limit: 30 }),
                  ]);
                  onBackupRestored(fresh, logs);
                  onToast(`Backup restored from ${res.filePath}`);
                }
              } catch (e) {
                onError(e instanceof Error ? e.message : 'Backup restore failed');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
          >
            <Upload className="w-3.5 h-3.5" /> Restore Backup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
      <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
        <ShieldCheck className="w-4 h-4 text-blue-600" />
        <h2 className="font-bold text-slate-900 text-sm">Recent Audit Trail</h2>
      </div>
      <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 text-xs">
        {auditLogs.map((log) => (
          <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
            <div>
              <span className="font-mono font-semibold text-blue-700 mr-2">{log.action}</span>
              <span className="text-slate-700">{log.summary}</span>
            </div>
            <span className="text-slate-400 whitespace-nowrap">
              {log.actor} • {new Date(log.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          </div>
        ))}
        {auditLogs.length === 0 && (
          <div className="py-8 text-center text-slate-400">No audit events recorded yet.</div>
        )}
      </div>
    </div>
  );
}
