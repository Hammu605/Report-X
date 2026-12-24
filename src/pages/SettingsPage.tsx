import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Cloud,
  CloudOff,
  Download,
  FolderOpen,
  HardDrive,
  ImagePlus,
  LogOut,
  QrCode,
  Receipt,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Upload,
} from 'lucide-react';
import { labApi } from '../lib/api';
import {
  getCloudSyncSnapshot,
  scheduleBackgroundSync,
  signInWithGoogleDesktopFlow,
  signInWithGoogleIdToken,
  signOutCloud,
  subscribeCloudSync,
  syncNow,
  type CloudSyncSnapshot,
} from '../lib/firebaseSync';
import { AUTH_PORTAL_BASE_URL, QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { DEFAULT_ACCEPTED_PAYMENT_METHODS } from '../shared/subscriptionHelpers';
import { formatDateTimeShort } from '../lib/format';
import { getSamplePreviewVisit } from '../lib/pageSetupPreview';
import { buildQrPortalReportHtml, buildReceiptPrintHtml } from '../shared/printTemplates';
import type {
  AuditLogEntry,
  LabSettings,
  ReceiptFormat,
  TaxMode,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../shared/types';

function clampGstPercent(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(100, Math.max(0, val));
}

function normalizeTaxSettings(s: LabSettings): LabSettings {
  return {
    ...s,
    taxEnabled: Boolean(s.taxEnabled),
    taxMode: s.taxMode ?? 'exempt',
    gstPercent: clampGstPercent(Number(s.gstPercent ?? 0)),
    gstin: s.gstin ?? '',
    stateName: s.stateName ?? '',
  };
}

interface SettingsPageProps {
  onOpenPageSetup?: () => void;
  updateInfo?: UpdateCheckResult | null;
  updateProgress?: UpdateProgressEvent | null;
  onCheckUpdates?: () => Promise<UpdateCheckResult>;
  onInstallUpdate?: () => void;
}

export default function SettingsPage({
  onOpenPageSetup,
  updateInfo,
  updateProgress,
  onCheckUpdates,
  onInstallUpdate,
}: SettingsPageProps) {
  const [settings, setSettings] = useState<LabSettings | null>(null);
  const [runtime, setRuntime] = useState<{ isPortable: boolean; dataDir: string; version: string } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cloud, setCloud] = useState<CloudSyncSnapshot>(() => getCloudSyncSnapshot());
  const [manualTokenOpen, setManualTokenOpen] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const qrPreviewHtml = useMemo(
    () => (settings ? buildQrPortalReportHtml(getSamplePreviewVisit(false), settings) : ''),
    [settings],
  );
  const billPreviewHtml = useMemo(
    () =>
      settings
        ? buildReceiptPrintHtml(getSamplePreviewVisit(false), settings, settings.receiptFormatDefault)
        : '',
    [settings],
  );

  useEffect(() => subscribeCloudSync(setCloud), []);

  useEffect(() => {
    Promise.all([labApi.getSettings(), labApi.getRuntimeInfo(), labApi.listAuditLogs({ limit: 30 })])
      .then(([s, r, logs]) => {
        setSettings(normalizeTaxSettings(s));
        setRuntime(r);
        setAuditLogs(logs);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load settings'));
  }, []);

  if (!settings) {
    return (
      <div className="p-8 text-sm text-slate-400">
        {error ? <span className="text-rose-600">{error}</span> : 'Loading settings...'}
      </div>
    );
  }

  const update = <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => {
    setSettings((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: val };
      if (key === 'doctorName' || key === 'doctorQualification' || key === 'signatureDataUrl') {
        try {
          const sigs = prev.signatoriesJson ? JSON.parse(prev.signatoriesJson) : [];
          if (Array.isArray(sigs) && sigs.length > 0) {
            sigs[0] = {
              signatureImageDataUrl: key === 'signatureDataUrl' ? String(val) : String(sigs[0]?.signatureImageDataUrl ?? prev.signatureDataUrl ?? ''),
              title: key === 'doctorName' ? String(val) : String(sigs[0]?.title ?? prev.doctorName ?? ''),
              subTitle: key === 'doctorQualification' ? String(val) : String(sigs[0]?.subTitle ?? prev.doctorQualification ?? ''),
            };
            next.signatoriesJson = JSON.stringify(sigs);
          }
        } catch {
          // ignore malformed signatoriesJson
        }
      }
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const payload: LabSettings = {
        ...settings,
        taxEnabled: Boolean(settings.taxEnabled),
        taxMode: settings.taxMode ?? 'exempt',
        gstPercent: clampGstPercent(Number(settings.gstPercent ?? 0)),
        gstin: (settings.gstin ?? '').trim().toUpperCase(),
        stateName: (settings.stateName ?? '').trim(),
      };
      const saved = await labApi.updateSettings(payload);
      setSettings(normalizeTaxSettings(saved));
      scheduleBackgroundSync();
      setMessage('Settings saved cleanly.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-5 py-2.5 rounded-lg shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}

      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
          {message}
        </div>
      )}

      {/* Gmail Login & Cloud Sync */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cloud.user ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
              {cloud.user ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-semibold text-slate-900 text-sm">Cloud Sync &amp; Gmail Account</h2>
              <div className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                <span className={`font-medium ${cloud.user ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {cloud.user ? cloud.user.email : 'Local mode (Not signed in)'}
                </span>
                {cloud.lastSyncedAt && !cloud.lastError && (
                  <span className="text-slate-400">• Synced {formatDateTimeShort(cloud.lastSyncedAt)}</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {cloud.user ? (
              <>
                <button
                  type="button"
                  disabled={cloud.syncing}
                  onClick={() => syncNow('settings-manual').catch((e) => setError(e instanceof Error ? e.message : 'Sync failed'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloud.syncing ? 'animate-spin' : ''}`} />
                  {cloud.syncing ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    signOutCloud().catch((e) => setError(e instanceof Error ? e.message : 'Sign-out failed'))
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
                      .then((u) => setMessage(`Connected Gmail: ${u.email}`))
                      .catch((e) => setError(e instanceof Error ? e.message : 'Google sign-in failed'))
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

        {cloud.lastError && (
          <div className="px-3 py-2 rounded-lg text-xs border bg-rose-50 border-rose-200 text-rose-700">
            Sync issue: {cloud.lastError}
          </div>
        )}

        {manualTokenOpen && !cloud.user && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="text-[11px] text-slate-600 font-mono">{AUTH_PORTAL_BASE_URL}/auth.html</div>
            <div className="flex gap-2">
              <input
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste Google ID Token..."
                className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono bg-white"
              />
              <button
                type="button"
                onClick={() =>
                  signInWithGoogleIdToken(manualToken)
                    .then((u) => {
                      setManualToken('');
                      setManualTokenOpen(false);
                      setMessage(`Connected Gmail: ${u.email}`);
                    })
                    .catch((e) => setError(e instanceof Error ? e.message : 'Invalid token'))
                }
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium"
              >
                Connect
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Lab Profile */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-slate-900 text-sm">Laboratory Profile & Branding</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Lab Name</label>
            <input value={settings.labName} onChange={(e) => update('labName', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tagline</label>
            <input value={settings.tagline} onChange={(e) => update('tagline', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Phone Numbers</label>
            <input value={settings.phones} onChange={(e) => update('phones', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input value={settings.email} onChange={(e) => update('email', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Lab Address</label>
            <input value={settings.address} onChange={(e) => update('address', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Lab Logo</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const url = await labApi.pickImageDataUrl();
                    if (url) update('logoDataUrl', url);
                  }}
                  className="text-xs text-blue-600 font-medium inline-flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload
                </button>
                {settings.logoDataUrl && (
                  <button type="button" onClick={() => update('logoDataUrl', '')} className="text-xs text-rose-600">
                    Clear
                  </button>
                )}
              </div>
            </div>
            {settings.logoDataUrl ? (
              <img src={settings.logoDataUrl} alt="Logo" className="h-14 object-contain" />
            ) : (
              <div className="h-14 flex items-center text-xs text-slate-400">No logo uploaded</div>
            )}
            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1">
              <input
                type="checkbox"
                checked={(settings.watermarkMode ?? 'off') !== 'off'}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  setSettings((prev) =>
                    prev
                      ? {
                          ...prev,
                          watermarkEnabled: enabled,
                          watermarkMode: enabled
                            ? (prev.watermarkText ?? '').trim()
                              ? 'text'
                              : prev.watermarkDataUrl
                                ? 'image'
                                : 'text'
                            : 'off',
                          watermarkText:
                            enabled && !prev.watermarkDataUrl && !(prev.watermarkText ?? '').trim()
                              ? prev.labName
                              : prev.watermarkText,
                        }
                      : prev,
                  );
                }}
              />
              Show watermark on reports (configure style in Page Setup → Watermark)
            </label>
          </div>

          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Doctor Signature</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const url = await labApi.pickImageDataUrl();
                    if (url) update('signatureDataUrl', url);
                  }}
                  className="text-xs text-blue-600 font-medium inline-flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload
                </button>
                {settings.signatureDataUrl && (
                  <button type="button" onClick={() => update('signatureDataUrl', '')} className="text-xs text-rose-600">
                    Clear
                  </button>
                )}
              </div>
            </div>
            {settings.signatureDataUrl ? (
              <img src={settings.signatureDataUrl} alt="Signature" className="h-14 object-contain" />
            ) : (
              <div className="h-14 flex items-center text-xs text-slate-400">No signature image uploaded</div>
            )}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <input value={settings.doctorName} onChange={(e) => update('doctorName', e.target.value)} placeholder="Doctor Name" className="px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
              <input value={settings.doctorQualification} onChange={(e) => update('doctorQualification', e.target.value)} placeholder="Qualification / Regd No." className="px-2.5 py-1.5 border border-slate-200 rounded text-xs" />
            </div>
          </div>
        </div>

        {/* Custom Top Header Banner Image (Blank Paper / With Letterhead) + D.M.L.T. / Technician + Bottom Legal Footer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-800 block">Top Header Banner Image (With Letterhead)</span>
                <span className="text-[11px] text-slate-600">
                  Size: <strong>190mm × 28mm</strong> • <strong>2244 × 330 px</strong> (300 DPI) or <strong>1500 × 220 px</strong>
                </span>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const url = await labApi.pickImageDataUrl();
                    if (url) update('bannerDataUrl', url);
                  }}
                  className="text-xs text-blue-700 font-semibold inline-flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload
                </button>
                {settings.bannerDataUrl && (
                  <button type="button" onClick={() => update('bannerDataUrl', '')} className="text-xs text-rose-600 font-medium">
                    Clear
                  </button>
                )}
              </div>
            </div>
            {settings.bannerDataUrl ? (
              <img src={settings.bannerDataUrl} alt="Top Letterhead Banner" className="w-full h-14 object-contain bg-slate-50 rounded border border-slate-200" />
            ) : (
              <div className="h-14 flex items-center text-xs text-slate-500">
                Optional: upload a ready-made top header design image instead of text header
              </div>
            )}
          </div>

          <div className="p-3.5 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.dualSignatureEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSettings((prev) =>
                      prev
                        ? {
                            ...prev,
                            dualSignatureEnabled: checked,
                            techName: checked && !prev.techName.trim() ? 'D.M.L.T.' : prev.techName,
                          }
                        : prev,
                    );
                  }}
                />
                Second Signatory (D.M.L.T. / Technician)
              </label>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const url = await labApi.pickImageDataUrl();
                    if (url) update('techSignatureDataUrl', url);
                  }}
                  className="text-xs text-blue-700 font-semibold inline-flex items-center gap-1"
                >
                  <ImagePlus className="w-3.5 h-3.5" /> Upload
                </button>
                {settings.techSignatureDataUrl && (
                  <button type="button" onClick={() => update('techSignatureDataUrl', '')} className="text-xs text-rose-600 font-medium">
                    Clear
                  </button>
                )}
              </div>
            </div>
            {settings.techSignatureDataUrl ? (
              <img src={settings.techSignatureDataUrl} alt="D.M.L.T. Signature" className="h-10 object-contain" />
            ) : (
              <div className="h-10 flex items-center text-xs text-slate-500">
                Leave blank for manual pen sign space above D.M.L.T.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                value={settings.techName}
                onChange={(e) => update('techName', e.target.value)}
                placeholder="D.M.L.T."
                className="px-2.5 py-1.5 border border-slate-200 rounded text-xs"
              />
              <input
                value={settings.techQualification}
                onChange={(e) => update('techQualification', e.target.value)}
                placeholder="Sub-title (optional)"
                className="px-2.5 py-1.5 border border-slate-200 rounded text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Report Bottom Line Left (Blank Paper / With Letterhead)
            </label>
            <input
              value={settings.footerText}
              onChange={(e) => update('footerText', e.target.value)}
              placeholder="e.g. This Report is Not Valid for Medico Legal Purpose."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Report Bottom Line Right (Jurisdiction / Note)
            </label>
            <input
              value={settings.footerRightText ?? ''}
              onChange={(e) => update('footerRightText', e.target.value)}
              placeholder="e.g. All Subject To Tohana Jurisdiction only."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* Print, Letterhead & Thermal Defaults */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-slate-900 text-sm">Printing, Letterhead & Barcode Defaults</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <label className="h-full min-h-[72px] flex items-center gap-2.5 text-xs font-semibold text-slate-800 px-3.5 py-3 border border-slate-200 rounded-xl bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.letterheadDefault}
              onChange={(e) => update('letterheadDefault', e.target.checked)}
              className="rounded border-slate-300"
            />
            Default: With Letterhead
          </label>
          <label className="h-full min-h-[72px] flex items-center gap-2.5 text-xs font-semibold text-slate-800 px-3.5 py-3 border border-slate-200 rounded-xl bg-slate-50/70 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.showSignatureDefault}
              onChange={(e) => update('showSignatureDefault', e.target.checked)}
              className="rounded border-slate-300"
            />
            Default: Print Doctor Signature
          </label>
          <div className="h-full min-h-[72px] flex flex-col justify-center px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Default Bill / Receipt Format</label>
            <select
              value={settings.receiptFormatDefault}
              onChange={(e) => update('receiptFormatDefault', e.target.value as ReceiptFormat)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="a4">A4 Full Page</option>
              <option value="a5">A5 Half Page</option>
              <option value="80mm">80mm Thermal POS</option>
              <option value="58mm">58mm Thermal POS</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
          <div className="h-full min-h-[72px] flex flex-col justify-center px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Barcode Sticker Width (mm)</label>
            <input
              type="number"
              value={settings.barcodeWidthMm}
              onChange={(e) => update('barcodeWidthMm', Number(e.target.value) || 50)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
            />
          </div>
          <div className="h-full min-h-[72px] flex flex-col justify-center px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70">
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Barcode Sticker Height (mm)</label>
            <input
              type="number"
              value={settings.barcodeHeightMm}
              onChange={(e) => update('barcodeHeightMm', Number(e.target.value) || 25)}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white"
            />
          </div>
          <div className="h-full min-h-[72px] flex items-center justify-between gap-2 px-3.5 py-3 border border-blue-200 bg-blue-50/80 rounded-xl">
            <div className="text-xs text-slate-800 flex items-center gap-2 font-medium">
              <Sliders className="w-4 h-4 text-blue-700 shrink-0" />
              <span>Page Setup &amp; Margins</span>
            </div>
            {onOpenPageSetup && (
              <button
                type="button"
                onClick={onOpenPageSetup}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Open Page Setup <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Billing & Tax (GST) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Receipt className="w-4 h-4 text-blue-600" />
          <h2 className="font-semibold text-slate-900 text-sm">Billing & Tax (GST)</h2>
        </div>

        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50/60">
          <input
            type="checkbox"
            checked={Boolean(settings.taxEnabled)}
            onChange={(e) => {
              const checked = e.target.checked;
              setSettings((prev) =>
                prev
                  ? {
                      ...prev,
                      taxEnabled: checked,
                      taxMode:
                        checked && (!prev.taxMode || prev.taxMode === 'exempt')
                          ? 'exclusive'
                          : prev.taxMode,
                      gstPercent:
                        checked && (!prev.gstPercent || prev.gstPercent <= 0)
                          ? 18
                          : prev.gstPercent,
                    }
                  : prev,
              );
            }}
          />
          Enable Tax / GST on Bills & Receipts
        </label>
        {settings.taxEnabled && settings.taxMode === 'exempt' && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
            Tax Mode is currently set to Exempt — select Exclusive or Inclusive to apply GST to new visits.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tax Mode</label>
            <select
              value={settings.taxMode ?? 'exempt'}
              onChange={(e) => update('taxMode', e.target.value as TaxMode)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="exempt">Exempt / No GST</option>
              <option value="exclusive">Exclusive (added on top of subtotal)</option>
              <option value="inclusive">Inclusive (included in MRP)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GST Rate (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              value={settings.gstPercent ?? 0}
              onChange={(e) => update('gstPercent', clampGstPercent(Number(e.target.value)))}
              placeholder="e.g. 5, 12, 18"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GSTIN</label>
            <input
              type="text"
              value={settings.gstin ?? ''}
              onChange={(e) => update('gstin', e.target.value.toUpperCase())}
              placeholder="03AABCU9603R1ZM"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Place of Supply / State Name</label>
            <input
              type="text"
              value={settings.stateName ?? ''}
              onChange={(e) => update('stateName', e.target.value)}
              placeholder="e.g. Punjab"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>

      {/* QR Code Report Settings + Live Report Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-blue-600 shrink-0" />
            <h2 className="font-semibold text-slate-900 text-sm">QR Report PDF Settings &amp; Live Preview</h2>
          </div>
          <span className="text-xs font-mono text-slate-500">{QR_PORTAL_BASE_URL}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Header Display</label>
              <select
                value={settings.qrIncludeHeader === false ? 'without_header' : 'with_header'}
                onChange={(e) => update('qrIncludeHeader', e.target.value === 'with_header')}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="with_header">With Lab Header</option>
                <option value="without_header">Without Header (No Top Gap)</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowSignature !== false}
                  onChange={(e) => update('qrShowSignature', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Doctor Signature</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowTechSignature !== false}
                  onChange={(e) => update('qrShowTechSignature', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show D.M.L.T. / Technician</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.qrShowWatermark)}
                  onChange={(e) => update('qrShowWatermark', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Watermark on QR PDF</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowBarcode !== false}
                  onChange={(e) => update('qrShowBarcode', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show UID Barcode</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowPatientQr !== false}
                  onChange={(e) => update('qrShowPatientQr', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show QR Code inside PDF</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowTimes !== false}
                  onChange={(e) => update('qrShowTimes', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Collected / Reported Times</span>
              </label>

              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowTestMethod !== undefined ? Boolean(settings.qrShowTestMethod) : Boolean(settings.showTestMethod)}
                  onChange={(e) => update('qrShowTestMethod', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Test Method</span>
              </label>

              <label className="sm:col-span-2 flex items-center gap-2.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.qrShowFooter !== false}
                  onChange={(e) => update('qrShowFooter', e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Show Footer &amp; Page Numbers</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="text-xs font-semibold text-slate-600 mb-1.5">Live QR Scan PDF Preview</div>
            <div className="border border-slate-200 rounded-xl bg-slate-100 p-2 overflow-hidden">
              <iframe
                title="Live QR Report Preview"
                srcDoc={qrPreviewHtml}
                className="w-full h-[360px] bg-white rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Lab Payment QR, Bank & IFSC Details + Live Bill Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-emerald-600 shrink-0" />
          <h2 className="font-semibold text-slate-900 text-sm">
            Lab Bill Payment QR, Bank &amp; IFSC Details
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Lab UPI ID (GPay / PhonePe / Paytm)
              </label>
              <input
                type="text"
                value={settings.paymentUpiId ?? ''}
                onChange={(e) => update('paymentUpiId', e.target.value)}
                placeholder="e.g. yourlab@okicici"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">UPI Payee Name</label>
              <input
                type="text"
                value={settings.paymentUpiName ?? ''}
                onChange={(e) => update('paymentUpiName', e.target.value)}
                placeholder={settings.labName || 'Diagnostic Lab'}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Account Holder Name</label>
              <input
                type="text"
                value={settings.bankAccountHolder ?? ''}
                onChange={(e) => update('bankAccountHolder', e.target.value)}
                placeholder="Account holder name"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank Name</label>
              <input
                type="text"
                value={settings.bankName ?? ''}
                onChange={(e) => update('bankName', e.target.value)}
                placeholder="e.g. HDFC Bank / SBI"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank Account Number</label>
              <input
                type="text"
                value={settings.bankAccountNumber ?? ''}
                onChange={(e) => update('bankAccountNumber', e.target.value)}
                placeholder="e.g. 50100456789123"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">IFSC Code</label>
              <input
                type="text"
                value={settings.bankIfsc ?? ''}
                onChange={(e) => update('bankIfsc', e.target.value.toUpperCase())}
                placeholder="e.g. HDFC0001234"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Branch Name</label>
              <input
                type="text"
                value={settings.bankBranch ?? ''}
                onChange={(e) => update('bankBranch', e.target.value)}
                placeholder="Main Branch"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Accepted Payment Modes</label>
              <input
                type="text"
                value={settings.acceptedPaymentMethods ?? DEFAULT_ACCEPTED_PAYMENT_METHODS}
                onChange={(e) => update('acceptedPaymentMethods', e.target.value)}
                placeholder={DEFAULT_ACCEPTED_PAYMENT_METHODS}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="text-xs font-semibold text-slate-600 mb-1.5">Live Bill / Receipt QR Preview ({settings.receiptFormatDefault.toUpperCase()})</div>
            <div className="border border-slate-200 rounded-xl bg-slate-100 p-2 overflow-hidden">
              <iframe
                title="Live Bill Receipt Preview"
                srcDoc={billPreviewHtml}
                className="w-full h-[360px] bg-white rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Numbering & Local Data Backup */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <h2 className="font-semibold text-slate-900 text-sm">Numbering & Local Data Backup</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">UID Prefix</label>
            <input value={settings.uidPrefix} onChange={(e) => update('uidPrefix', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Next Patient UID</label>
            <input type="number" value={settings.nextUid} onChange={(e) => update('nextUid', Number(e.target.value) || 1)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Invoice Prefix</label>
            <input value={settings.invoicePrefix} onChange={(e) => update('invoicePrefix', e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Next Invoice No</label>
            <input type="number" value={settings.nextInvoiceNo} onChange={(e) => update('nextInvoiceNo', Number(e.target.value) || 1)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <HardDrive className="w-4 h-4 text-slate-400" />
            <span>
              Version <strong>v{runtime?.version || '1.7.0'}</strong> • Mode:{' '}
              <strong>{runtime?.isPortable ? 'Portable (.exe folder)' : 'Installed Local PC'}</strong> •{' '}
              <span className="font-mono">{runtime?.dataDir || 'browser'}</span>
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={checkingUpdate || updateProgress?.status === 'downloading' || updateProgress?.status === 'installing'}
              onClick={async () => {
                setError(null);
                setCheckingUpdate(true);
                try {
                  const res = onCheckUpdates ? await onCheckUpdates() : await labApi.checkForUpdates();
                  if (res.error) {
                    setError(res.error);
                  } else if (res.updateAvailable) {
                    setMessage(`Update v${res.latestVersion} is ready to install.`);
                  } else {
                    setMessage(`You are on the latest version (v${res.currentVersion}).`);
                  }
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed to check updates');
                } finally {
                  setCheckingUpdate(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-blue-200 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-100 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {checkingUpdate ? 'Checking...' : 'Check for Updates'}
            </button>

            {updateInfo?.updateAvailable && updateInfo.downloadUrl && onInstallUpdate && (
              <button
                type="button"
                disabled={updateProgress?.status === 'downloading' || updateProgress?.status === 'installing'}
                onClick={onInstallUpdate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 disabled:opacity-60"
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
                setError(null);
                try {
                  const res = await labApi.backupExport();
                  if (res.saved) setMessage(`Backup exported to ${res.filePath}`);
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Backup export failed');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-200 rounded-lg text-xs font-medium hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Backup (.json / .db)
            </button>
            <button
              type="button"
              onClick={async () => {
                setError(null);
                try {
                  const res = await labApi.backupImport();
                  if (res.restored) {
                    setMessage(`Backup restored from ${res.filePath}`);
                    const [fresh, logs] = await Promise.all([
                      labApi.getSettings(),
                      labApi.listAuditLogs({ limit: 30 }),
                    ]);
                    setSettings(normalizeTaxSettings(fresh));
                    setAuditLogs(logs);
                  }
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Backup restore failed');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" /> Restore Backup
            </button>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600" />
          <h2 className="font-semibold text-slate-900 text-sm">Recent Audit Trail</h2>
        </div>
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="py-2 flex items-center justify-between gap-3">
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
            <div className="py-4 text-center text-slate-400">No audit events recorded yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
