import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import https from 'node:https';
import os from 'node:os';

const DOMAIN_SALT = 'reportx-device-v1:';

export function hashMachineIdentifier(rawId: string): string {
  const clean = (rawId || 'fallback-host').trim();
  return crypto.createHash('sha256').update(`${DOMAIN_SALT}${clean}`).digest('hex');
}

function queryWindowsMachineGuid(): Promise<string | null> {
  if (process.platform !== 'win32') return Promise.resolve(null);
  return new Promise((resolve) => {
    execFile(
      'reg.exe',
      ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'],
      { timeout: 5000, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const m = /MachineGuid\s+REG_SZ\s+([^\r\n]+)/i.exec(stdout);
        resolve(m ? m[1].trim() : null);
      },
    );
  });
}

let cachedDeviceInfo: { deviceHash: string; deviceLabel: string } | null = null;

/**
 * Returns a stable SHA-256 device fingerprint (`[a-f0-9]{64}`) and human-readable
 * PC hostname used to cap free 7-day trials to at most 2 Gmail accounts per PC.
 * Avoids caching fallback identifiers when Windows registry temporarily fails.
 */
export async function getDeviceInfo(): Promise<{ deviceHash: string; deviceLabel: string }> {
  if (cachedDeviceInfo) return cachedDeviceInfo;
  const host = os.hostname() || 'Windows-PC';
  const winGuid = await queryWindowsMachineGuid();

  if (winGuid) {
    cachedDeviceInfo = {
      deviceHash: hashMachineIdentifier(winGuid),
      deviceLabel: host.slice(0, 64),
    };
    return cachedDeviceInfo;
  }

  let username = 'user';
  try {
    username = os.userInfo().username || 'user';
  } catch {
    // ignore restricted OS environments
  }
  const fallback = {
    deviceHash: hashMachineIdentifier(`${host}|${os.platform()}|${os.arch()}|${username}`),
    deviceLabel: host.slice(0, 64),
  };
  if (process.platform !== 'win32') {
    cachedDeviceInfo = fallback;
  }
  return fallback;
}

/**
 * Fetches trusted UTC server time via Node HTTPS HEAD (unaffected by Chromium CORS)
 * so Windows PC clock rollback cannot extend local 7-day trials or monthly expiry.
 */
export function fetchTrustedServerTimeMs(): Promise<number | null> {
  const probeUrl = (url: string): Promise<number | null> =>
    new Promise((resolve) => {
      const req = https.request(url, { method: 'HEAD', timeout: 6000 }, (res) => {
        res.resume();
        const rawDate = res.headers.date;
        if (!rawDate) {
          resolve(null);
          return;
        }
        const parsed = Date.parse(rawDate);
        resolve(!Number.isNaN(parsed) && parsed > 1_700_000_000_000 ? parsed : null);
      });
      req.on('error', () => resolve(null));
      req.on('timeout', () => {
        req.destroy();
        resolve(null);
      });
      req.end();
    });

  return probeUrl('https://report-x-77e45.web.app/auth.html').then((ms) =>
    ms != null ? ms : probeUrl('https://www.google.com/generate_204'),
  );
}
