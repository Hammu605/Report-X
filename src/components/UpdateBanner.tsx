import { AlertTriangle, Download, FolderOpen, RefreshCw, X } from 'lucide-react';
import { labApi } from '../lib/api';
import type { UpdateCheckResult, UpdateProgressEvent } from '../shared/types';

interface UpdateBannerProps {
  updateInfo: UpdateCheckResult | null;
  progress: UpdateProgressEvent | null;
  dismissed: boolean;
  onDismiss: () => void;
  onInstallNow: () => void;
}

function formatSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UpdateBanner({
  updateInfo,
  progress,
  dismissed,
  onDismiss,
  onInstallNow,
}: UpdateBannerProps) {
  const isBusy = progress?.status === 'downloading' || progress?.status === 'installing';
  const isError = progress?.status === 'error';

  if (dismissed && !isBusy) return null;
  if (!updateInfo?.updateAvailable && !isBusy && !isError) return null;

  return (
    <div
      className={`w-full border-b px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 ${
        isError
          ? 'bg-rose-50 border-rose-200 text-rose-800'
          : 'bg-blue-600 border-blue-700 text-white'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {isError ? (
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
        ) : isBusy ? (
          <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}

        <div className="min-w-0 flex-1">
          <div className="font-semibold truncate">
            {isBusy || isError
              ? progress?.message
              : `Update Available: Report-X v${updateInfo?.latestVersion} (Current v${updateInfo?.currentVersion})${
                  updateInfo?.fileSizeBytes ? ` • ${formatSizeMb(updateInfo.fileSizeBytes)}` : ''
                }`}
          </div>

          {progress?.downloadedPath && (
            <div className={`text-[11px] truncate mt-0.5 ${isError ? 'text-rose-600' : 'text-blue-100'}`}>
              File: {progress.downloadedPath}
            </div>
          )}

          {isBusy && (
            <div className="mt-1.5 w-full max-w-md bg-blue-800/60 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-white h-full transition-all duration-150"
                style={{ width: `${Math.max(4, Math.min(100, progress?.percent ?? 0))}%` }}
              />
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {(isBusy || isError || progress?.downloadedPath) && (
          <button
            type="button"
            onClick={() => labApi.openUpdatesFolder().catch(() => undefined)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              isError
                ? 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-100'
                : 'bg-blue-700/80 hover:bg-blue-800 text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Open Folder</span>
          </button>
        )}

        {!isBusy && updateInfo?.updateAvailable && (
          <button
            type="button"
            onClick={onInstallNow}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold transition-colors ${
              isError
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-white text-blue-700 hover:bg-blue-50 shadow-sm'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isError ? 'Retry Update' : 'Update Now & Restart'}</span>
          </button>
        )}

        {!isBusy && (
          <button
            type="button"
            onClick={onDismiss}
            title="Dismiss"
            className={`p-1 rounded-md ${
              isError ? 'hover:bg-rose-100 text-rose-700' : 'hover:bg-blue-500 text-blue-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
