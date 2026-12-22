import { app, type BrowserWindow } from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import type { UpdateCheckResult, UpdateProgressEvent } from '../src/shared/types';
import {
  compareSemver,
  isAllowedRedirectUrl,
  isAllowedRepoAssetUrl,
  parseChecksumManifest,
  parseVersionFromAssetName,
  selectBestUpdateAsset,
  toPowerShellSingleQuoted,
  type GitHubReleaseAsset,
} from '../src/shared/updateHelpers';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/Hammu605/Report-X/releases/latest';
const GITHUB_RELEASES_PAGE_URL =
  'https://github.com/Hammu605/Report-X/releases';
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const STALE_UPDATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface GitHubLatestReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

let updateInProgress = false;
let lastVerifiedUpdate: UpdateCheckResult | null = null;

/** Removes leftover temp installers/scripts older than 24 hours from `%TEMP%/Report-X-Updates`. */
export function cleanupStaleUpdateFiles(tempDir: string = app.getPath('temp')): void {
  try {
    const updateDir = path.join(tempDir, 'Report-X-Updates');
    if (!fs.existsSync(updateDir)) return;
    const now = Date.now();
    for (const entry of fs.readdirSync(updateDir)) {
      const fullPath = path.join(updateDir, entry);
      try {
        const stat = fs.statSync(fullPath);
        if (now - stat.mtimeMs > STALE_UPDATE_MAX_AGE_MS || entry.endsWith('.part')) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // ignore locked/in-use cleanup error
      }
    }
  } catch {
    // ignore cleanup failure
  }
}

export function isRunningPortableExe(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(env.PORTABLE_EXECUTABLE_FILE && env.PORTABLE_EXECUTABLE_FILE.trim().length > 0);
}

function fetchTextHttps(url: string, accept: string, redirectDepth = 0): Promise<string> {
  if (redirectDepth > 6) {
    return Promise.reject(new Error('Too many redirects during update check'));
  }
  if (!isAllowedRedirectUrl(url)) {
    return Promise.reject(new Error('Blocked untrusted update metadata host'));
  }

  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `Report-X/${app.getVersion()}`,
          Accept: accept,
        },
        timeout: 15_000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400) {
          const loc = res.headers.location;
          res.resume();
          if (!loc) {
            reject(new Error('Redirect response missing Location header'));
            return;
          }
          let nextUrl: string;
          try {
            nextUrl = new URL(loc, url).toString();
          } catch {
            reject(new Error('Malformed redirect URL'));
            return;
          }
          fetchTextHttps(nextUrl, accept, redirectDepth + 1).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`GitHub update check failed (HTTP ${res.statusCode ?? 'unknown'})`));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (c: Buffer) => {
          total += c.length;
          if (total > MAX_JSON_BYTES) {
            res.destroy(new Error('Update metadata response exceeded size limit'));
            return;
          }
          chunks.push(c);
        });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', reject);
      },
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('Update check request timed out')));
  });
}

function emitProgress(win: BrowserWindow | null, event: UpdateProgressEvent): void {
  if (win && !win.isDestroyed()) {
    win.webContents.send('lab:updateProgress', event);
  }
}

function safeUnlink(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // ignore unlink failure
  }
}

function verifyDownloadedBinary(
  filePath: string,
  expectedSha256: string | undefined,
  actualSha256: string,
): void {
  const fd = fs.openSync(filePath, 'r');
  try {
    const header = Buffer.alloc(2);
    const bytesRead = fs.readSync(fd, header, 0, 2, 0);
    if (bytesRead < 2 || header[0] !== 0x4d || header[1] !== 0x5a) {
      throw new Error('Downloaded file is not a valid Windows executable');
    }
  } finally {
    fs.closeSync(fd);
  }

  if (expectedSha256 && actualSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error('Update integrity check (SHA-256) failed. Download aborted.');
  }
}

function downloadFileWithProgress(
  url: string,
  destPath: string,
  expectedSha256: string | undefined,
  onProgress: (downloadedBytes: number, totalBytes: number) => void,
  redirectDepth = 0,
): Promise<void> {
  if (redirectDepth > 6) {
    return Promise.reject(new Error('Too many redirects while downloading update'));
  }
  const urlValid =
    redirectDepth === 0 ? isAllowedRepoAssetUrl(url) : isAllowedRedirectUrl(url);
  if (!urlValid) {
    return Promise.reject(new Error('Blocked untrusted update download host'));
  }

  const partPath = `${destPath}.part`;

  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `Report-X/${app.getVersion()}`,
          Accept: 'application/octet-stream',
        },
        timeout: 60_000,
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400) {
          const loc = res.headers.location;
          res.resume();
          if (!loc) {
            reject(new Error('Update download redirect missing Location header'));
            return;
          }
          let nextUrl: string;
          try {
            nextUrl = new URL(loc, url).toString();
          } catch {
            reject(new Error('Malformed download redirect URL'));
            return;
          }
          downloadFileWithProgress(
            nextUrl,
            destPath,
            expectedSha256,
            onProgress,
            redirectDepth + 1,
          ).then(resolve, reject);
          return;
        }

        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Update download failed (HTTP ${res.statusCode ?? 'unknown'})`));
          return;
        }

        const totalBytes = Number(res.headers['content-length'] || 0);
        let downloadedBytes = 0;
        let lastEmittedAt = 0;
        let settled = false;
        const hash = crypto.createHash('sha256');
        const fileStream = fs.createWriteStream(partPath);

        const failAndCleanup = (err: unknown) => {
          if (settled) return;
          settled = true;
          res.destroy();
          fileStream.destroy();
          safeUnlink(partPath);
          reject(err instanceof Error ? err : new Error(String(err)));
        };

        res.on('data', (chunk: Buffer) => {
          downloadedBytes += chunk.length;
          hash.update(chunk);
          const now = Date.now();
          if (now - lastEmittedAt >= 120 || (totalBytes > 0 && downloadedBytes >= totalBytes)) {
            lastEmittedAt = now;
            onProgress(downloadedBytes, totalBytes);
          }
        });

        res.on('error', failAndCleanup);
        fileStream.on('error', failAndCleanup);
        req.on('error', failAndCleanup);
        req.on('timeout', () => failAndCleanup(new Error('Update download timed out')));

        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close((closeErr) => {
            if (settled) return;
            if (closeErr) {
              failAndCleanup(closeErr);
              return;
            }
            if (downloadedBytes <= 0 || (totalBytes > 0 && downloadedBytes !== totalBytes)) {
              failAndCleanup(new Error('Downloaded update file was truncated or incomplete'));
              return;
            }
            try {
              const actualDigest = hash.digest('hex');
              verifyDownloadedBinary(partPath, expectedSha256, actualDigest);
              safeUnlink(destPath);
              fs.renameSync(partPath, destPath);
              settled = true;
              resolve();
            } catch (verifyErr) {
              failAndCleanup(verifyErr);
            }
          });
        });
      },
    );

    req.on('error', (err) => {
      safeUnlink(partPath);
      reject(err);
    });
    req.on('timeout', () => req.destroy(new Error('Update download timed out')));
  });
}

/**
 * Checks GitHub Releases (`Hammu605/Report-X/releases/latest`) for a newer version
 * matching the current runtime variant (Setup installer vs Portable executable).
 */
export async function checkForAppUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = app.getVersion();
  const isPortableExe = isRunningPortableExe();
  try {
    const rawJson = await fetchTextHttps(GITHUB_LATEST_RELEASE_URL, 'application/vnd.github+json');
    const release = JSON.parse(rawJson) as GitHubLatestReleaseResponse;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const selected = selectBestUpdateAsset(assets, isPortableExe);

    let sha256 = selected?.sha256;
    const checksumAsset = assets.find(
      (a) => a.name === 'SHA256SUMS.txt' && isAllowedRepoAssetUrl(a.browser_download_url),
    );
    if (selected && checksumAsset) {
      try {
        const manifestText = await fetchTextHttps(
          checksumAsset.browser_download_url,
          'text/plain',
        );
        const manifest = parseChecksumManifest(manifestText);
        if (manifest[selected.fileName]) {
          sha256 = manifest[selected.fileName];
        }
      } catch {
        // fallback to asset.digest if present
      }
    }

    const rawTag = (release.tag_name || '').replace(/^v/i, '').trim();
    const semverTag = /^\d+\.\d+\.\d+$/.test(rawTag) ? rawTag : '';
    const latestVersion = selected?.version || semverTag || currentVersion;
    const updateAvailable = Boolean(
      selected &&
        isAllowedRepoAssetUrl(selected.downloadUrl) &&
        compareSemver(selected.version, currentVersion) > 0 &&
        (!checksumAsset || Boolean(sha256)),
    );

    const result: UpdateCheckResult = {
      updateAvailable,
      currentVersion,
      latestVersion,
      releaseUrl: release.html_url || GITHUB_RELEASES_PAGE_URL,
      downloadUrl: selected?.downloadUrl || '',
      fileName: selected?.fileName || '',
      fileSizeBytes: selected?.fileSizeBytes || 0,
      sha256,
      releaseNotes: (release.body || '').trim(),
    };

    lastVerifiedUpdate = updateAvailable ? result : null;
    return result;
  } catch (err) {
    lastVerifiedUpdate = null;
    return {
      updateAvailable: false,
      currentVersion,
      latestVersion: currentVersion,
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
      downloadUrl: '',
      fileName: '',
      fileSizeBytes: 0,
      releaseNotes: '',
      error: err instanceof Error ? err.message : 'Unable to check updates',
    };
  }
}

export function buildWindowsUpdaterPowerShellScript(params: {
  pid: number;
  isPortableExe: boolean;
  downloadedPath: string;
  targetExePath: string;
  installDir: string;
}): string {
  const dl = toPowerShellSingleQuoted(params.downloadedPath);
  const lines: string[] = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    `Wait-Process -Id ${params.pid} -Timeout 30 -ErrorAction SilentlyContinue`,
    'Start-Sleep -Milliseconds 1200',
    `$dl = ${dl}`,
  ];

  if (params.isPortableExe) {
    const targetExe = toPowerShellSingleQuoted(params.targetExePath);
    lines.push(
      `$target = ${targetExe}`,
      'Start-Sleep -Milliseconds 1000',
      '$copied = $false',
      'for ($i = 0; $i -lt 12; $i++) {',
      '  try {',
      '    Copy-Item -LiteralPath $dl -Destination $target -Force -ErrorAction Stop',
      '    $copied = $true',
      '    break',
      '  } catch {',
      '    Start-Sleep -Milliseconds 1000',
      '  }',
      '}',
      'if ($copied) {',
      '  Remove-Item -LiteralPath $dl -Force -ErrorAction SilentlyContinue',
      '  Start-Process -FilePath $target',
      '} else {',
      '  Start-Process -FilePath $dl',
      '}',
    );
  } else {
    const installDir = toPowerShellSingleQuoted(params.installDir);
    const exePath = toPowerShellSingleQuoted(params.targetExePath);
    lines.push(
      `$installDir = ${installDir}`,
      `$exePath = ${exePath}`,
      '$proc = Start-Process -FilePath $dl -ArgumentList @("--updated", "/S", "--force-run", "/D=$installDir") -PassThru -Wait',
      'if ($proc -and $proc.ExitCode -eq 0) {',
      '  Remove-Item -LiteralPath $dl -Force -ErrorAction SilentlyContinue',
      '}',
      'Start-Process -FilePath $exePath',
    );
  }

  lines.push('Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue');
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Downloads the verified `.exe` update, checks integrity (`MZ` + exact size + SHA-256),
 * launches a detached PowerShell self-upgrade & restart script, and quits Report-X cleanly.
 */
export async function downloadAndInstallUpdate(
  win: BrowserWindow | null,
  payload: { downloadUrl: string; fileName: string; version: string },
): Promise<{ started: boolean; message?: string }> {
  if (updateInProgress) {
    return { started: false, message: 'An update download is already in progress.' };
  }

  if (process.platform !== 'win32') {
    const msg = 'Automatic .exe installation is only supported on Windows.';
    emitProgress(win, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: msg,
    });
    return { started: false, message: msg };
  }

  const isPortableExe = isRunningPortableExe();
  const safeName = path.basename(payload.fileName || '');
  const parsedVer = parseVersionFromAssetName(safeName, isPortableExe);

  if (
    !lastVerifiedUpdate ||
    !lastVerifiedUpdate.updateAvailable ||
    lastVerifiedUpdate.downloadUrl !== payload.downloadUrl ||
    lastVerifiedUpdate.fileName !== safeName ||
    lastVerifiedUpdate.latestVersion !== payload.version ||
    !parsedVer ||
    parsedVer !== payload.version
  ) {
    const msg = 'Update metadata mismatch or stale check. Please click "Check for Updates" again.';
    emitProgress(win, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: msg,
    });
    return { started: false, message: msg };
  }

  updateInProgress = true;
  const updateDir = path.join(app.getPath('temp'), 'Report-X-Updates');
  fs.mkdirSync(updateDir, { recursive: true });
  const downloadedPath = path.join(updateDir, safeName);

  emitProgress(win, {
    status: 'downloading',
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    message: `Downloading Report-X v${payload.version}...`,
  });

  try {
    await downloadFileWithProgress(
      lastVerifiedUpdate.downloadUrl,
      downloadedPath,
      lastVerifiedUpdate.sha256,
      (downloaded, total) => {
        const percent = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : 50;
        emitProgress(win, {
          status: 'downloading',
          percent,
          downloadedBytes: downloaded,
          totalBytes: total,
          message: `Downloading v${payload.version} (${percent}%)...`,
        });
      },
    );

    emitProgress(win, {
      status: 'installing',
      percent: 100,
      downloadedBytes: 0,
      totalBytes: 0,
      message: 'Installing update & restarting Report-X...',
    });

    const scriptPath = path.join(updateDir, `apply-update-${Date.now()}.ps1`);
    const scriptBody = buildWindowsUpdaterPowerShellScript({
      pid: process.pid,
      isPortableExe,
      downloadedPath,
      targetExePath: isPortableExe
        ? process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
        : process.execPath,
      installDir: path.dirname(process.execPath),
    });

    fs.writeFileSync(scriptPath, `\uFEFF${scriptBody}`, 'utf8');

    const spawned = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        },
      );
      child.once('spawn', () => {
        child.unref();
        resolve({ ok: true });
      });
      child.once('error', (err) => {
        resolve({ ok: false, error: err.message });
      });
    });

    if (!spawned.ok) {
      throw new Error(spawned.error || 'Could not start Windows PowerShell updater.');
    }

    setTimeout(() => {
      app.quit();
    }, 350);

    return { started: true };
  } catch (err) {
    updateInProgress = false;
    const msg = err instanceof Error ? err.message : 'Update installation failed';
    emitProgress(win, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      message: msg,
    });
    return { started: false, message: msg };
  }
}
