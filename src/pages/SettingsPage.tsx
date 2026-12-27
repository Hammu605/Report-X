import { useEffect, useState } from 'react';
import {
  Barcode,
  Building2,
  CheckCircle2,
  Droplets,
  FileText,
  HardDrive,
  MessageSquare,
  PenTool,
  QrCode,
  Receipt,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import AccountOrgSection from '../components/settings/AccountOrgSection';
import BackupUpdatesAuditSection from '../components/settings/BackupUpdatesAuditSection';
import BarcodeGeneratorSection from '../components/settings/BarcodeGeneratorSection';
import BillingQrSection from '../components/settings/BillingQrSection';
import ShareMessagesSection from '../components/settings/ShareMessagesSection';
import { labApi } from '../lib/api';
import {
  getCloudSyncSnapshot,
  scheduleBackgroundSync,
  subscribeCloudSync,
  type CloudSyncSnapshot,
} from '../lib/firebaseSync';
import { syncAllActivePartnerPortals } from '../lib/partnerPortalService';
import type { SubscriptionRuntimeState } from '../shared/subscriptionTypes';
import type {
  AuditLogEntry,
  BarcodeSheetDefaults,
  LabSettings,
  UpdateCheckResult,
  UpdateProgressEvent,
} from '../shared/types';
import PageSetupPage from './PageSetupPage';

export type SettingsSectionId =
  | 'account'
  | 'organization'
  | 'report-printing'
  | 'signatures'
  | 'invoice'
  | 'watermark'
  | 'share-messages'
  | 'barcode-generator'
  | 'gst'
  | 'payment-qr'
  | 'qr-portal'
  | 'updates-backup'
  | 'audit';

interface SettingsPageProps {
  initialSection?: SettingsSectionId;
  onOpenPageSetup?: () => void;
  subState?: SubscriptionRuntimeState;
  onOpenUpgrade?: () => void;
  updateInfo?: UpdateCheckResult | null;
  updateProgress?: UpdateProgressEvent | null;
  onCheckUpdates?: () => Promise<UpdateCheckResult>;
  onInstallUpdate?: () => void;
}

const NAV_GROUPS: ReadonlyArray<{
  group: string;
  items: ReadonlyArray<{ id: SettingsSectionId; label: string; Icon: typeof User }>;
}> = [
  {
    group: 'ACCOUNT',
    items: [
      { id: 'account', label: 'Account', Icon: User },
      { id: 'organization', label: 'Organization', Icon: Building2 },
    ],
  },
  {
    group: 'WORKSPACE',
    items: [
      { id: 'report-printing', label: 'Report Printing', Icon: FileText },
      { id: 'signatures', label: 'Signatures', Icon: PenTool },
      { id: 'invoice', label: 'Invoice', Icon: Receipt },
      { id: 'watermark', label: 'Watermark Studio', Icon: Droplets },
      { id: 'share-messages', label: 'Share Messages', Icon: MessageSquare },
      { id: 'barcode-generator', label: 'Barcode Generator', Icon: Barcode },
    ],
  },
  {
    group: 'BILLING & QR',
    items: [
      { id: 'gst', label: 'GST & Tax', Icon: Receipt },
      { id: 'payment-qr', label: 'Payment QR & Bank', Icon: Wallet },
      { id: 'qr-portal', label: 'QR Report Viewer', Icon: QrCode },
    ],
  },
  {
    group: 'SYSTEM',
    items: [
      { id: 'updates-backup', label: 'Updates & Backups', Icon: HardDrive },
      { id: 'audit', label: 'Audit Trail', Icon: ShieldCheck },
    ],
  },
];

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

export default function SettingsPage({
  initialSection = 'account',
  subState,
  onOpenUpgrade,
  updateInfo,
  updateProgress,
  onCheckUpdates,
  onInstallUpdate,
}: SettingsPageProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>(initialSection);
  const [settings, setSettings] = useState<LabSettings | null>(null);
  const [runtimeInfo, setRuntimeInfo] = useState<{ isPortable: boolean; version: string }>({
    isPortable: false,
    version: '1.8.0',
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [cloud, setCloud] = useState<CloudSyncSnapshot>(() => getCloudSyncSnapshot());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    Promise.all([labApi.getSettings(), labApi.getRuntimeInfo(), labApi.listAuditLogs({ limit: 30 })])
      .then(([s, rt, logs]) => {
        setSettings(normalizeTaxSettings(s));
        setRuntimeInfo({ isPortable: rt.isPortable, version: rt.version || '1.8.0' });
        setAuditLogs(logs);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load settings'));
  }, []);

  useEffect(() => {
    const unsub = subscribeCloudSync(setCloud);
    return () => unsub();
  }, []);

  const showToast = (msg: string) => {
    setMessage(msg);
    window.setTimeout(() => {
      setMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const handleSave = async (override?: Partial<LabSettings>, toastLabel = 'Settings saved successfully.') => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const merged: LabSettings = { ...settings, ...override };
      const gstPercent = clampGstPercent(Number(merged.gstPercent ?? 0));
      const payload: Partial<LabSettings> = {
        ...merged,
        taxEnabled: Boolean(merged.taxEnabled),
        taxMode: merged.taxMode ?? 'exempt',
        gstPercent,
        gstin: (merged.gstin ?? '').trim(),
        stateName: (merged.stateName ?? '').trim(),
      };
      const saved = await labApi.updateSettings(payload);
      setSettings(normalizeTaxSettings(saved));
      scheduleBackgroundSync();
      syncAllActivePartnerPortals(saved).catch(() => undefined);
      showToast(toastLabel);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <div className="p-6 text-sm text-slate-400">Loading settings...</div>;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500">
          Manage your account, workspace printing, share messages, barcode generator, billing &amp; backups
        </p>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      {message && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-600 text-white shadow-xl flex items-center gap-2 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Settings Sub-Sidebar (Reportify Pro /settings style) */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-4 sticky top-4">
          {NAV_GROUPS.map((grp) => (
            <div key={grp.group}>
              <div className="px-2.5 pb-1 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                {grp.group}
              </div>
              <div className="space-y-0.5">
                {grp.items.map(({ id, label, Icon }) => {
                  const active = activeSection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setActiveSection(id);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-blue-50 text-blue-700 border border-blue-200/80'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Right Active Section Workspace */}
        <div className="lg:col-span-9 min-w-0">
          {(activeSection === 'account' || activeSection === 'organization') && (
            <AccountOrgSection
              tab={activeSection}
              settings={settings}
              setSettings={setSettings}
              cloud={cloud}
              subState={subState}
              onOpenUpgrade={onOpenUpgrade}
              saving={saving}
              onSave={() => handleSave(undefined, 'Organization & account settings saved.')}
              onToast={showToast}
              onError={setError}
            />
          )}

          {activeSection === 'report-printing' && (
            <PageSetupPage
              embedded
              hideTabBar
              initialTab="print"
              initialSettings={settings}
              onSaved={(saved) => setSettings(normalizeTaxSettings(saved))}
            />
          )}

          {activeSection === 'signatures' && (
            <PageSetupPage
              embedded
              hideTabBar
              initialTab="signature"
              initialSettings={settings}
              onSaved={(saved) => setSettings(normalizeTaxSettings(saved))}
            />
          )}

          {activeSection === 'invoice' && (
            <PageSetupPage
              embedded
              hideTabBar
              initialTab="invoice"
              initialSettings={settings}
              onSaved={(saved) => setSettings(normalizeTaxSettings(saved))}
            />
          )}

          {activeSection === 'watermark' && (
            <PageSetupPage
              embedded
              hideTabBar
              initialTab="watermark"
              initialSettings={settings}
              onSaved={(saved) => setSettings(normalizeTaxSettings(saved))}
            />
          )}

          {activeSection === 'share-messages' && (
            <ShareMessagesSection
              labName={settings.labName}
              shareTemplatesJson={settings.shareTemplatesJson}
              onChangeJson={(nextJson) =>
                setSettings((s) => (s ? { ...s, shareTemplatesJson: nextJson } : s))
              }
              saving={saving}
              onSave={() => handleSave(undefined, 'Share message templates saved.')}
            />
          )}

          {activeSection === 'barcode-generator' && (
            <BarcodeGeneratorSection
              labName={settings.labName}
              barcodeSheetJson={settings.barcodeSheetJson}
              onChangeJson={(nextJson) =>
                setSettings((s) => (s ? { ...s, barcodeSheetJson: nextJson } : s))
              }
              saving={saving}
              onSaveDefaults={(cfg?: BarcodeSheetDefaults) =>
                handleSave(
                  cfg ? { barcodeSheetJson: JSON.stringify(cfg) } : undefined,
                  'Barcode generator layout saved as default.',
                )
              }
              onToast={showToast}
              onError={setError}
            />
          )}

          {(activeSection === 'gst' || activeSection === 'payment-qr' || activeSection === 'qr-portal') && (
            <BillingQrSection
              tab={activeSection}
              settings={settings}
              setSettings={setSettings}
              saving={saving}
              onSave={() => handleSave(undefined, 'Billing & QR settings saved.')}
            />
          )}

          {(activeSection === 'updates-backup' || activeSection === 'audit') && (
            <BackupUpdatesAuditSection
              tab={activeSection}
              runtimeInfo={runtimeInfo}
              auditLogs={auditLogs}
              updateInfo={updateInfo}
              updateProgress={updateProgress}
              onCheckUpdates={onCheckUpdates}
              onInstallUpdate={onInstallUpdate}
              onBackupRestored={(freshSettings, freshLogs) => {
                setSettings(normalizeTaxSettings(freshSettings));
                setAuditLogs(freshLogs);
              }}
              onToast={showToast}
              onError={setError}
            />
          )}
        </div>
      </div>
    </div>
  );
}
