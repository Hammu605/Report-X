import { useState } from 'react';
import BufferedNumberInput from '../BufferedNumberInput';
import {
  Building2,
  Cloud,
  CloudOff,
  Crown,
  LogOut,
  RefreshCw,
  Save,
  UserCheck,
} from 'lucide-react';
import {
  signInWithGoogleDesktopFlow,
  signInWithGoogleIdToken,
  signOutCloud,
  syncNow,
  type CloudSyncSnapshot,
} from '../../lib/firebaseSync';
import { formatDateTimeShort } from '../../lib/format';
import { AUTH_PORTAL_BASE_URL } from '../../shared/firebaseConfig';
import { isAdminEmail, isContributorEmail } from '../../shared/subscriptionHelpers';
import type { SubscriptionRuntimeState } from '../../shared/subscriptionTypes';
import type { LabSettings } from '../../shared/types';

interface AccountOrgSectionProps {
  tab: 'account' | 'organization';
  settings: LabSettings;
  setSettings: React.Dispatch<React.SetStateAction<LabSettings | null>>;
  cloud: CloudSyncSnapshot;
  subState?: SubscriptionRuntimeState;
  onOpenUpgrade?: () => void;
  saving: boolean;
  onSave: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function AccountOrgSection({
  tab,
  settings,
  setSettings,
  cloud,
  subState,
  onOpenUpgrade,
  saving,
  onSave,
  onToast,
  onError,
}: AccountOrgSectionProps) {
  const [manualTokenOpen, setManualTokenOpen] = useState(false);
  const [manualIdToken, setManualIdToken] = useState('');

  const isAdmin = isAdminEmail(cloud.user?.email, cloud.user?.emailVerified ?? false);
  const isContributor = isContributorEmail(cloud.user?.email, cloud.user?.emailVerified ?? false);
  const roleBadge = isAdmin ? 'ADMIN' : isContributor ? 'CATALOGUE CONTRIBUTOR' : 'LAB OWNER';

  if (tab === 'account') {
    return (
      <div className="space-y-5">
        {/* Account Card (Reportify Pro Account Hub + Cloud Sync) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3.5">
              {cloud.user?.photoURL ? (
                <img
                  src={cloud.user.photoURL}
                  alt={cloud.user.displayName || 'User'}
                  className="w-12 h-12 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-lg">
                  {(cloud.user?.displayName || cloud.user?.email || 'R').charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    {cloud.user?.displayName || 'Offline Lab Account'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${
                      isAdmin
                        ? 'bg-amber-100 text-amber-800'
                        : isContributor
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {roleBadge}
                  </span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {cloud.user ? cloud.user.email : 'Signed out (Offline SQLite storage)'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cloud.user ? (
                <>
                  <button
                    type="button"
                    disabled={cloud.syncing}
                    onClick={() =>
                      syncNow('settings-manual').catch((e) =>
                        onError(e instanceof Error ? e.message : 'Sync failed'),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloud.syncing ? 'animate-spin' : ''}`} />
                    {cloud.syncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      signOutCloud().catch((e) =>
                        onError(e instanceof Error ? e.message : 'Sign-out failed'),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cloud.syncing}
                    onClick={() =>
                      signInWithGoogleDesktopFlow()
                        .then((u) => onToast(`Connected Gmail: ${u.email}`))
                        .catch((e) => onError(e instanceof Error ? e.message : 'Google sign-in failed'))
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
                  >
                    <Cloud className="w-4 h-4" />
                    {cloud.syncing ? 'Connecting...' : 'Sign in with Google'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualTokenOpen((o) => !o)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    Paste Token
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] text-slate-500">Account UID</div>
              <div className="font-mono font-semibold text-slate-800 truncate mt-0.5">
                {cloud.user?.uid ?? 'local-device'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] text-slate-500">Verification Status</div>
              <div className="font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                <UserCheck className="w-3.5 h-3.5" />
                {cloud.user?.emailVerified ? 'Verified Gmail' : 'Local / Unverified'}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] text-slate-500">Firebase Cloud Sync</div>
              <div className="font-semibold text-slate-800 flex items-center gap-1.5 mt-0.5">
                {cloud.user ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                    {cloud.lastSyncedAt ? formatDateTimeShort(cloud.lastSyncedAt) : 'Connected'}
                  </>
                ) : (
                  <>
                    <CloudOff className="w-3.5 h-3.5 text-slate-400" /> Offline Only
                  </>
                )}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] text-slate-500">Subscription Plan</div>
              <div className="flex items-center justify-between gap-2 mt-0.5">
                <span className="font-semibold text-slate-800 capitalize flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5 text-amber-500" />
                  {subState?.access.isAdmin
                    ? 'Admin Unlimited'
                    : subState?.record?.plan === 'pro'
                      ? `Pro (${subState.access.daysRemaining}d left)`
                      : `Trial (${subState?.access.daysRemaining ?? 7}d left)`}
                </span>
                {onOpenUpgrade && !subState?.access.isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenUpgrade}
                    className="text-[11px] font-semibold text-blue-600 hover:underline"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>
          </div>

          {cloud.lastError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              Sync note: {cloud.lastError}
            </div>
          )}

          {!cloud.user && manualTokenOpen && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-[11px] text-slate-600">
                Sign in at <span className="font-mono text-blue-600">{AUTH_PORTAL_BASE_URL}</span> and paste token if
                browser callback is blocked:
              </p>
              <div className="flex gap-2">
                <input
                  value={manualIdToken}
                  onChange={(e) => setManualIdToken(e.target.value)}
                  placeholder="Paste Google ID Token..."
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onError(null);
                    signInWithGoogleIdToken(manualIdToken)
                      .then((u) => {
                        setManualTokenOpen(false);
                        setManualIdToken('');
                        onToast(`Connected Gmail: ${u.email}`);
                      })
                      .catch((e) => onError(e instanceof Error ? e.message : 'Token sign-in failed'));
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                >
                  Connect
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Organization Tab (Lab Profile + Footer lines + Sequence Prefixes — NO duplicate Logo/Signature/Watermark!)
  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Organization Details</h2>
              <p className="text-xs text-slate-500">
                Lab identity, contact info, NABL license, and UID / Invoice numbering prefixes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Organization
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Lab / Diagnostic Center Name</label>
            <input
              value={settings.labName}
              onChange={(e) => setSettings((s) => (s ? { ...s, labName: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tagline</label>
            <input
              value={settings.tagline}
              onChange={(e) => setSettings((s) => (s ? { ...s, tagline: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Phones</label>
            <input
              value={settings.phones}
              onChange={(e) => setSettings((s) => (s ? { ...s, phones: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input
              value={settings.email}
              onChange={(e) => setSettings((s) => (s ? { ...s, email: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Website</label>
            <input
              value={settings.website}
              onChange={(e) => setSettings((s) => (s ? { ...s, website: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">NABL / License Number</label>
            <input
              value={settings.nablNumber}
              onChange={(e) => setSettings((s) => (s ? { ...s, nablNumber: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Full Lab Address</label>
            <input
              value={settings.address}
              onChange={(e) => setSettings((s) => (s ? { ...s, address: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Left Footer Legal Note</label>
            <input
              value={settings.footerText}
              onChange={(e) => setSettings((s) => (s ? { ...s, footerText: e.target.value } : s))}
              placeholder="e.g., This Report is Not Valid for Medico Legal Purpose."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Right Footer Disclaimer</label>
            <input
              value={settings.footerRightText ?? ''}
              onChange={(e) => setSettings((s) => (s ? { ...s, footerRightText: e.target.value } : s))}
              placeholder="e.g., All Subject To City Jurisdiction only."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* Patient UID & Invoice Numbering */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900">Numbering &amp; Default Receipt Size</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">UID Prefix</label>
            <input
              value={settings.uidPrefix}
              onChange={(e) => setSettings((s) => (s ? { ...s, uidPrefix: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Next UID Counter</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              required
              value={settings.nextUid}
              ariaLabel="Next UID Counter"
              onValueChange={(n) => n !== null && setSettings((s) => (s ? { ...s, nextUid: n } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Invoice Prefix</label>
            <input
              value={settings.invoicePrefix}
              onChange={(e) => setSettings((s) => (s ? { ...s, invoicePrefix: e.target.value } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Next Invoice Counter</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              required
              value={settings.nextInvoiceNo}
              ariaLabel="Next Invoice Counter"
              onValueChange={(n) => n !== null && setSettings((s) => (s ? { ...s, nextInvoiceNo: n } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
