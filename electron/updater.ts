import { app, shell, type BrowserWindow } from 'electron';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import type { UpdateCheckResult, UpdateProgressEvent } from '../src/shared/types';
import {
  buildWindowsUpdaterVbsScript,
  compareSemver,
  isAllowedRedirectUrl,
  isAllowedRepoAssetUrl,
  parseChecksumManifest,
  parseVersionFromAssetName,
  selectBestUpdateAsset,
  type GitHubReleaseAsset,
} from '../src/shared/updateHelpers';

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/Hammu605/Report-X/releases/latest';
const GITHUB_RELEASES_PAGE_URL =
  'https://github.com/Hammu605/Report-X/releases';
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const STALE_UPDATE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface GitHubLatestReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  assets?: GitHubReleaseAsset[];
}

let updateInProgress = false;
let lastVerifiedUpdate: UpdateCheckResult | null = null;

/** Returns the visible Downloads folder used for Report-X update installers. */
export function getUpdatesDownloadDir(): string {
  let baseDownloads = '';
  try {
    baseDownloads = app.getPath('downloads');
  } catch {
    baseDownloads = app.getPath('temp');
  }
  const dir = path.join(baseDownloads, 'Report-X-Updates');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Opens the Report-X updates download folder in Windows File Explorer. */
export async function openUpdatesDownloadDir(): Promise<string> {
  const dir = getUpdatesDownloadDir();
  await shell.openPath(dir);
  return dir;
}

/** Removes leftover `.part` files and temp scripts older than 7 days. */
export function cleanupStaleUpdateFiles(tempDir: string = app.getPath('temp')): void {
  const dirs = [path.join(tempDir, 'Report-X-Updates')];
  try {
    dirs.push(path.join(app.getPath('downloads'), 'Report-X-Updates'));
  } catch {
    // ignore if downloads path unavailable in test
  }

  const now = Date.now();
  for (const updateDir of dirs) {
    try {
      if (!fs.existsSync(updateDir)) continue;
      for (const entry of fs.readdirSync(updateDir)) {
        const fullPath = path.join(updateDir, entry);
        try {
          const stat = fs.statSync(fullPath);
          if (entry.endsWith('.part') || now - stat.mtimeMs > STALE_UPDATE_MAX_AGE_MS) {
            fs.unlinkSync(fullPath);
          }
        } catch {
          // ignore locked cleanup failure
        }
      }
    } catch {
      // ignore folder error
    }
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

function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(256 * 1024);
    let read = 0;
    while ((read = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, read));
    }
    return hash.digest('hex');
  } finally {
    fs.closeSync(fd);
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

function hasVerifiedExistingInstaller(
  filePath: string,
  expectedSizeBytes: number,
  expectedSha256?: string,
): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size <= 0) return false;
    if (expectedSizeBytes > 0 && stat.size !== expectedSizeBytes) return false;
    const digest = computeFileSha256(filePath);
    verifyDownloadedBinary(filePath, expectedSha256, digest);
    return true;
  } catch {
    return false;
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

/**
 * Downloads the verified `.exe` into `Downloads/Report-X-Updates`, verifies SHA-256 + `MZ`,
 * spawns a detached `cmd.exe` installer helper (silent `/S` with automatic interactive fallback),
 * and quits Report-X cleanly so the installer can overwrite and restart into the new version.
 */
export async function downloadAndInstallUpdate(
  win: BrowserWindow | null,
  payload: { downloadUrl: string; fileName: string; version: string },
): Promise<{ started: boolean; downloadedPath?: string; message?: string }> {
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
  const downloadDir = getUpdatesDownloadDir();
  const downloadedPath = path.join(downloadDir, safeName);
  const scriptTempDir = path.join(app.getPath('temp'), 'Report-X-Updates');
  fs.mkdirSync(scriptTempDir, { recursive: true });
  const logPath = path.join(scriptTempDir, 'update.log');

  try {
    if (
      hasVerifiedExistingInstaller(
        downloadedPath,
        lastVerifiedUpdate.fileSizeBytes,
        lastVerifiedUpdate.sha256,
      )
    ) {
      emitProgress(win, {
        status: 'downloading',
        percent: 100,
        downloadedBytes: lastVerifiedUpdate.fileSizeBytes,
        totalBytes: lastVerifiedUpdate.fileSizeBytes,
        downloadedPath,
        message: `Verified existing download in ${downloadedPath}`,
      });
    } else {
      emitProgress(win, {
        status: 'downloading',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: lastVerifiedUpdate.fileSizeBytes,
        downloadedPath,
        message: `Downloading v${payload.version} to Downloads\\Report-X-Updates...`,
      });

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
            downloadedPath,
            message: `Downloading v${payload.version} (${percent}%)...`,
          });
        },
      );
    }

    emitProgress(win, {
      status: 'installing',
      percent: 100,
      downloadedBytes: lastVerifiedUpdate.fileSizeBytes,
      totalBytes: lastVerifiedUpdate.fileSizeBytes,
      downloadedPath,
      message: `Saved to Downloads\\Report-X-Updates\\${safeName} — installing & restarting...`,
    });

    const scriptPath = path.join(scriptTempDir, `apply-update-${Date.now()}.vbs`);
    const scriptBody = buildWindowsUpdaterVbsScript(process.pid, isPortableExe);
    fs.writeFileSync(scriptPath, scriptBody, 'utf8');

    const targetExePath = isPortableExe
      ? process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
      : process.execPath;

    const spawned = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      const child = spawn('wscript.exe', ['//B', '//Nologo', scriptPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          RX_DL: downloadedPath,
          RX_EXE: process.execPath,
          RX_TARGET: targetExePath,
          RX_LOG: logPath,
        },
      });
      child.once('spawn', () => {
        child.unref();
        resolve({ ok: true });
      });
      child.once('error', (err) => {
        resolve({ ok: false, error: err.message });
      });
    });

    if (!spawned.ok) {
      throw new Error(spawned.error || 'Could not launch Windows update installer.');
    }

    setTimeout(() => {
      app.quit();
    }, 450);

    return { started: true, downloadedPath };
  } catch (err) {
    updateInProgress = false;
    const msg = err instanceof Error ? err.message : 'Update installation failed';
    emitProgress(win, {
      status: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      downloadedPath,
      message: msg,
    });
    return { started: false, downloadedPath, message: msg };
  }
}
