import { useState } from 'react';
import { AlertCircle, Cloud, FlaskConical, KeyRound, Lock, WifiOff } from 'lucide-react';
import {
  signInWithGoogleDesktopFlow,
  signInWithGoogleIdToken,
  type CloudSyncSnapshot,
} from '../lib/firebaseSync';
import { AUTH_PORTAL_BASE_URL } from '../shared/firebaseConfig';

interface LoginGateScreenProps {
  cloud: CloudSyncSnapshot;
  version: string;
}

export default function LoginGateScreen({ cloud, version }: LoginGateScreenProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const errorText = localError || cloud.lastError;
  const busy = cloud.syncing || submitting;

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setSubmitting(true);
    try {
      await signInWithGoogleDesktopFlow();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTokenLogin = async () => {
    setLocalError(null);
    setSubmitting(true);
    try {
      await signInWithGoogleIdToken(manualToken);
      setManualToken('');
      setManualOpen(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Invalid Google ID token.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-[420px]">
        {/* Centered Brand Header matching Reportify Pro */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm mb-3">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div className="text-base font-bold tracking-tight text-slate-900">Report-X</div>
          <h1 className="text-2xl font-bold text-slate-900 mt-4">Sign into your account</h1>
          <p className="text-xs text-slate-500 mt-1.5 max-w-sm">
            Sign in with Gmail to unlock lab registration, reports, test catalogue, and automatic multi-PC cloud sync.
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-7 space-y-5">
          {!cloud.online && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                You appear offline. First-time sign-in requires internet access. Once signed in, Report-X saves your session locally and works offline too.
              </span>
            </div>
          )}

          {errorText && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{errorText}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy || !cloud.online}
            onClick={handleGoogleLogin}
            className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1H12v2.98h5.35c-.23 1.48-1.69 4.35-5.35 4.35-3.22 0-5.85-2.67-5.85-5.95s2.63-5.95 5.85-5.95c1.83 0 3.06.78 3.76 1.45l2.57-2.48C16.68 3.96 14.54 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.59-.06-1.05-.3-1.1z"
              />
            </svg>
            <span>{busy ? 'Waiting for Google sign-in...' : 'Continue with Google (Gmail)'}</span>
          </button>

          {submitting && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setSubmitting(false)}
                className="text-xs text-slate-500 hover:text-slate-800 underline"
              >
                Cancel waiting &amp; try again
              </button>
            </div>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              or
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            onClick={() => setManualOpen((prev) => !prev)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-slate-500" />
            <span>{manualOpen ? 'Hide Manual Token Login' : 'Paste Google ID Token (Firewall Fallback)'}</span>
          </button>

          {manualOpen && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-[11px] text-slate-600 leading-relaxed">
                Open{' '}
                <span className="font-mono text-blue-700">{AUTH_PORTAL_BASE_URL}/auth.html</span>{' '}
                in any browser, sign in with Gmail, and paste the token here:
              </div>
              <input
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste Google ID Token..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
              <button
                type="button"
                disabled={busy || !manualToken.trim()}
                onClick={handleTokenLogin}
                className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                Verify &amp; Sign In
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> Account-Scoped Workspace
            </span>
            <span className="inline-flex items-center gap-1">
              <Cloud className="w-3 h-3" /> v{version}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
