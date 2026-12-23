import { randomBytes, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { shell } from 'electron';
import { AUTH_PORTAL_BASE_URL } from '../src/shared/firebaseConfig';
import type { GoogleAuthBridgeResult } from '../src/shared/types';

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderResultPage(title: string, messageHtml: string, ok: boolean): string {
  const accent = ok ? '#059669' : '#dc2626';
  const bg = ok ? '#ecfdf5' : '#fef2f2';
  return `<!doctype html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background:#f8fafc; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; color:#0f172a; }
  .box { max-width:420px; background:#fff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; text-align:center; box-shadow:0 8px 24px rgba(15,23,42,.08); }
  .pill { display:inline-block; padding:6px 14px; border-radius:999px; background:${bg}; color:${accent}; font-weight:700; font-size:13px; margin-bottom:12px; }
  h1 { margin:0 0 8px; font-size:19px; }
  p { margin:0; color:#475569; font-size:14px; line-height:1.5; }
</style>
</head>
<body>
  <div class="box">
    <div class="pill">Report-X</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${messageHtml}</p>
  </div>
</body>
</html>`;
}

let activeAbort: (() => void) | null = null;

/**
 * Launches the hosted Google Auth flow in the user's real browser so Google never blocks
 * sign-in as an embedded WebView, receiving the resulting Google ID token over 127.0.0.1.
 */
export function signInWithGoogleDesktop(timeoutMs = 180_000): Promise<GoogleAuthBridgeResult> {
  if (activeAbort) {
    activeAbort();
    activeAbort = null;
  }

  return new Promise((resolve, reject) => {
    const expectedState = randomBytes(16).toString('hex');
    const expectedBuf = Buffer.from(expectedState, 'utf8');
    let settled = false;
    let timer: NodeJS.Timeout | null = null;

    const cleanup = (server: http.Server) => {
      if (timer) clearTimeout(timer);
      activeAbort = null;
      try {
        server.closeAllConnections?.();
        server.close();
      } catch {
        // ignore close race
      }
    };

    const server = http.createServer((req, res) => {
      const reqPath = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      if (req.method === 'POST' && reqPath === '/callback') {
        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let tooLarge = false;

        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > 64 * 1024) {
            if (!tooLarge) {
              tooLarge = true;
              res.writeHead(413, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(renderResultPage('Payload Too Large', 'Sign-in payload exceeded 64 KB limit.', false));
              req.destroy();
            }
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', () => {
          if (tooLarge) return;
          const rawBody = Buffer.concat(chunks).toString('utf8');
          const form = new URLSearchParams(rawBody);
          const state = form.get('state') || '';
          const idToken = form.get('idToken') || '';
          const email = form.get('email') || '';
          const displayName = form.get('displayName') || '';

          const stateBuf = Buffer.from(state, 'utf8');
          const stateMatches =
            stateBuf.length === expectedBuf.length && timingSafeEqual(stateBuf, expectedBuf);

          if (!stateMatches || !idToken) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(
              renderResultPage(
                'Invalid Sign-In State',
                'Please return to Report-X and try signing in again.',
                false,
              ),
            );
            return;
          }

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderResultPage(
              'Gmail Connected!',
              `Signed in as <strong>${escapeHtml(email || 'Google Account')}</strong>. You can close this browser tab and return to Report-X.`,
              true,
            ),
          );
          if (!settled) {
            settled = true;
            cleanup(server);
            resolve({ idToken, email, displayName });
          }
        });
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    });

    activeAbort = () => {
      if (!settled) {
        settled = true;
        cleanup(server);
        reject(new Error('Replaced by a newer Google Sign-In attempt.'));
      }
    };

    server.on('error', (err) => {
      if (!settled) {
        settled = true;
        cleanup(server);
        reject(err);
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo | null;
      if (!addr) {
        settled = true;
        cleanup(server);
        reject(new Error('Could not bind local Google Auth callback port.'));
        return;
      }
      const authUrl = `${AUTH_PORTAL_BASE_URL}/auth.html?port=${addr.port}&state=${expectedState}`;
      shell.openExternal(authUrl).catch((err) => {
        if (!settled) {
          settled = true;
          cleanup(server);
          reject(err);
        }
      });

      timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup(server);
          reject(new Error('Google Sign-In timed out. You can also copy & paste the token from the browser.'));
        }
      }, timeoutMs);
    });
  });
}
