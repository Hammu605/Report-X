import { useEffect, useMemo, useState } from 'react';
import BufferedNumberInput from '../components/BufferedNumberInput';
import {
  Ban,
  CheckCircle2,
  Clock,
  CreditCard,
  FlaskConical,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import AdminTestSubmissionsTab from '../components/AdminTestSubmissionsTab';
import { renderQrSvg } from '../shared/codes';
import {
  buildUpiPaymentUri,
  DEFAULT_BILLING_CONFIG,
  evaluateSubscriptionAccess,
} from '../shared/subscriptionHelpers';
import type { BillingConfig, SubscriptionRecord } from '../shared/subscriptionTypes';
import {
  adminApproveSubscriptionDays,
  adminListAllSubscriptions,
  adminRejectPaymentRequest,
  adminRestoreSubscriptionSnapshot,
  adminRevertToTrialOrUnpaid,
  adminSaveBillingConfig,
  adminSetSubscriptionStatus,
} from '../lib/subscriptionService';

interface AdminBillingPageProps {
  initialBillingConfig: BillingConfig;
  onBillingConfigUpdated: (cfg: BillingConfig) => void;
}

type FilterTab = 'all' | 'pending_utr' | 'trial' | 'pro' | 'expired';
type AdminSectionTab = 'billing' | 'global-tests';

export default function AdminBillingPage({
  initialBillingConfig,
  onBillingConfigUpdated,
}: AdminBillingPageProps) {
  const [adminSection, setAdminSection] = useState<AdminSectionTab>('billing');
  const [cfg, setCfg] = useState<BillingConfig>(() => ({
    ...DEFAULT_BILLING_CONFIG,
    ...initialBillingConfig,
  }));
  const [priceInput, setPriceInput] = useState(() =>
    String(initialBillingConfig.monthlyPriceInr || DEFAULT_BILLING_CONFIG.monthlyPriceInr),
  );
  const [price90Input, setPrice90Input] = useState(() =>
    String(initialBillingConfig.price90DaysInr || DEFAULT_BILLING_CONFIG.price90DaysInr),
  );
  const [price365Input, setPrice365Input] = useState(() =>
    String(initialBillingConfig.price365DaysInr || DEFAULT_BILLING_CONFIG.price365DaysInr),
  );
  const [savingCfg, setSavingCfg] = useState(false);
  const [subs, setSubs] = useState<SubscriptionRecord[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [tab, setTab] = useState<FilterTab>('pending_utr');
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [undoRecord, setUndoRecord] = useState<SubscriptionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSubs = async () => {
    setLoadingSubs(true);
    setError(null);
    try {
      const list = await adminListAllSubscriptions();
      setSubs(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user subscriptions');
    } finally {
      setLoadingSubs(false);
    }
  };

  useEffect(() => {
    loadSubs();
  }, []);

  const previewUri = buildUpiPaymentUri(
    { ...cfg, monthlyPriceInr: Number(priceInput) || cfg.monthlyPriceInr || 350 },
    'sample@gmail.com',
  );
  let previewQrUrl: string | null = null;
  if (previewUri) {
    try {
      previewQrUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderQrSvg(previewUri, 132))}`;
    } catch {
      previewQrUrl = null;
    }
  }

  const handleSaveCfg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await adminSaveBillingConfig({
        ...cfg,
        monthlyPriceInr: Number(priceInput),
        price90DaysInr: Number(price90Input),
        price365DaysInr: Number(price365Input),
      });
      setCfg(saved);
      setPriceInput(String(saved.monthlyPriceInr));
      setPrice90Input(String(saved.price90DaysInr));
      setPrice365Input(String(saved.price365DaysInr));
      onBillingConfigUpdated(saved);
      setMessage('UPI billing configuration saved! Sabhi users ke paywall par turant update ho jayega.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save UPI billing settings');
    } finally {
      setSavingCfg(false);
    }
  };

  const runUserAction = async (
    uid: string,
    fn: () => Promise<void>,
    successText: string,
    previousSnapshot?: SubscriptionRecord,
  ) => {
    setBusyUid(uid);
    setError(null);
    setMessage(null);
    try {
      await fn();
      setUndoRecord(previousSnapshot ?? null);
      setMessage(successText);
      await loadSubs();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyUid(null);
    }
  };

  const handleUndoLast = async () => {
    if (!undoRecord) return;
    const snap = undoRecord;
    await runUserAction(
      snap.uid,
      () => adminRestoreSubscriptionSnapshot(snap),
      `Undid last change for ${snap.email} — previous plan restored.`,
    );
    setUndoRecord(null);
  };

  const nowMs = Date.now();
  const stats = useMemo(() => {
    let pendingUtr = 0;
    let activeTrial = 0;
    let activePro = 0;
    let expiredOrBlocked = 0;
    for (const s of subs) {
      if (s.paymentRequest?.requestStatus === 'pending') pendingUtr += 1;
      const ev = evaluateSubscriptionAccess(s, s.email, nowMs);
      if (ev.reason === 'trial_active') activeTrial += 1;
      else if (ev.reason === 'pro_active') activePro += 1;
      else if (!ev.isAdmin) expiredOrBlocked += 1;
    }
    return { total: subs.length, pendingUtr, activeTrial, activePro, expiredOrBlocked };
  }, [subs, nowMs]);

  const filteredSubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subs.filter((s) => {
      const ev = evaluateSubscriptionAccess(s, s.email, nowMs);
      if (tab === 'pending_utr' && s.paymentRequest?.requestStatus !== 'pending') return false;
      if (tab === 'trial' && ev.reason !== 'trial_active') return false;
      if (tab === 'pro' && ev.reason !== 'pro_active') return false;
      if (tab === 'expired' && (ev.allowed || ev.isAdmin)) return false;
      if (!q) return true;
      return (
        s.email.toLowerCase().includes(q) ||
        s.labName.toLowerCase().includes(q) ||
        s.displayName.toLowerCase().includes(q) ||
        (s.paymentRequest?.utr || '').toLowerCase().includes(q)
      );
    });
  }, [subs, tab, query, nowMs]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            Admin Control Panel
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Set ₹{cfg.monthlyPriceInr}/month UPI QR, approve trials &amp; UTRs, and approve contributor tests for all labs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setAdminSection('billing')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                adminSection === 'billing' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" /> Subscriptions &amp; UPI
            </button>
            <button
              type="button"
              onClick={() => setAdminSection('global-tests')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold ${
                adminSection === 'global-tests' ? 'bg-purple-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" /> Global Test Approvals
            </button>
          </div>
          {adminSection === 'billing' && (
            <button
              type="button"
              onClick={loadSubs}
              disabled={loadingSubs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSubs ? 'animate-spin' : ''}`} />
              Refresh Users
            </button>
          )}
        </div>
      </div>

      {adminSection === 'global-tests' ? (
        <AdminTestSubmissionsTab />
      ) : (
        <>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          {error}
        </div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>{message}</span>
          {undoRecord && (
            <button
              type="button"
              disabled={busyUid === undoRecord.uid}
              onClick={handleUndoLast}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-semibold text-[11px]"
            >
              <RotateCcw className="w-3 h-3" /> Undo
            </button>
          )}
        </div>
      )}

      {/* UPI Billing Configuration Card */}
      <form
        onSubmit={handleSaveCfg}
        className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm grid grid-cols-1 lg:grid-cols-4 gap-5"
      >
        <div className="lg:col-span-3 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <QrCode className="w-4 h-4 text-blue-600" />
            <span>Direct UPI Payment Setup (Visible on User Paywall)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Your UPI ID (PhonePe / GPay / Paytm) *
              </label>
              <input
                type="text"
                value={cfg.upiId}
                onChange={(e) => setCfg((c) => ({ ...c, upiId: e.target.value }))}
                placeholder="e.g. harman@okaxis or 9876543210@ybl"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payee Name</label>
              <input
                type="text"
                value={cfg.payeeName}
                onChange={(e) => setCfg((c) => ({ ...c, payeeName: e.target.value }))}
                placeholder="Report-X Subscription"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">1 Month Price (₹ INR)</label>
              <BufferedNumberInput
                allowDecimal={false}
                min={1}
                required
                value={priceInput}
                ariaLabel="1 Month Price"
                onValueChange={(_n, raw) => setPriceInput(raw)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">90 Days Price (₹ INR)</label>
              <BufferedNumberInput
                allowDecimal={false}
                min={1}
                required
                value={price90Input}
                ariaLabel="90 Days Price"
                onValueChange={(_n, raw) => setPrice90Input(raw)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">1 Year Price (₹ INR)</label>
              <BufferedNumberInput
                allowDecimal={false}
                min={1}
                required
                value={price365Input}
                ariaLabel="1 Year Price"
                onValueChange={(_n, raw) => setPrice365Input(raw)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                WhatsApp / Support Phone
              </label>
              <input
                type="text"
                value={cfg.supportPhone}
                onChange={(e) => setCfg((c) => ({ ...c, supportPhone: e.target.value }))}
                placeholder="+91 98765-43210"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Instructions Shown Below QR Code
            </label>
            <input
              type="text"
              value={cfg.instructions}
              onChange={(e) => setCfg((c) => ({ ...c, instructions: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={savingCfg}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" />
            {savingCfg ? 'Saving...' : 'Save UPI Billing Settings'}
          </button>
        </div>

        <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
          {previewQrUrl ? (
            <>
              <img
                src={previewQrUrl}
                alt="Live UPI QR Preview"
                className="w-32 h-32 rounded-lg bg-white p-1 border border-slate-200"
              />
              <div className="text-[11px] font-semibold text-slate-700 mt-2">
                Live ₹{cfg.monthlyPriceInr} QR Preview
              </div>
              <div className="text-[10px] font-mono text-slate-500 truncate max-w-full">
                {cfg.upiId}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400">
              Enter your UPI ID (`@ybl`, `@okaxis`, etc.) to preview live scannable payment QR
            </div>
          )}
        </div>
      </form>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Total Users</div>
          <div className="text-xl font-bold text-slate-900 mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
          <div className="text-[11px] text-amber-700 font-semibold">Pending UTR</div>
          <div className="text-xl font-bold text-amber-800 mt-0.5">{stats.pendingUtr}</div>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5">
          <div className="text-[11px] text-blue-700">Active 7-Day Trials</div>
          <div className="text-xl font-bold text-blue-800 mt-0.5">{stats.activeTrial}</div>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
          <div className="text-[11px] text-emerald-700">Paid Pro Users</div>
          <div className="text-xl font-bold text-emerald-800 mt-0.5">{stats.activePro}</div>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5">
          <div className="text-[11px] text-rose-700">Expired / Blocked</div>
          <div className="text-xl font-bold text-rose-800 mt-0.5">{stats.expiredOrBlocked}</div>
        </div>
      </div>

      {/* Filters + Users List */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['pending_utr', `Pending UTR (${stats.pendingUtr})`],
                ['all', 'All Users'],
                ['trial', 'Active Trial'],
                ['pro', 'Paid Pro'],
                ['expired', 'Expired / Blocked'],
              ] as Array<[FilterTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  tab === id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Gmail, Lab, UTR..."
              className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredSubs.map((s) => {
            const ev = evaluateSubscriptionAccess(s, s.email, nowMs);
            const busy = busyUid === s.uid;
            const expiryText = ev.effectiveExpiryMs
              ? new Date(ev.effectiveExpiryMs).toLocaleDateString('en-IN', { dateStyle: 'medium' })
              : '—';

            return (
              <div key={s.uid} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{s.email || s.uid}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        ev.isAdmin
                          ? 'bg-purple-100 text-purple-700'
                          : ev.reason === 'pro_active'
                            ? 'bg-emerald-100 text-emerald-700'
                            : ev.reason === 'trial_active'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {ev.isAdmin
                        ? 'ADMIN'
                        : ev.reason === 'pro_active'
                          ? `PRO (${ev.daysRemaining}d left)`
                          : ev.reason === 'trial_active'
                            ? `TRIAL (${ev.daysRemaining}d left)`
                            : ev.reason === 'blocked'
                              ? 'BLOCKED'
                              : 'EXPIRED'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>Lab: <strong>{s.labName || '—'}</strong></span>
                    <span>PC: {s.deviceLabel || '—'}</span>
                    <span>Valid Until: <strong>{expiryText}</strong></span>
                    <span>v{s.appVersion || '?'}</span>
                  </div>

                  {s.paymentRequest && (
                    <div className="mt-1.5 inline-flex flex-wrap items-center gap-2 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        UTR: <strong className="font-mono">{s.paymentRequest.utr}</strong> (₹
                        {s.paymentRequest.amountInr}
                        {s.paymentRequest.planDays ? ` • ${s.paymentRequest.planDays}d` : ''})
                      </span>
                      <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-white border border-amber-200">
                        {s.paymentRequest.requestStatus}
                      </span>
                      {s.paymentRequest.note && (
                        <span className="text-[11px] text-amber-700">“{s.paymentRequest.note}”</span>
                      )}
                    </div>
                  )}
                </div>

                {!ev.isAdmin && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runUserAction(
                          s.uid,
                          () => adminApproveSubscriptionDays(s.uid, 30, `Set 30 Days (₹${cfg.monthlyPriceInr})`, 'set'),
                          `${s.email} set to 30 Days Pro (from today).`,
                          s,
                        )
                      }
                      title="Sets validity to 30 days from today (double-tap safe)"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> 30d (₹{cfg.monthlyPriceInr})
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runUserAction(
                          s.uid,
                          () => adminApproveSubscriptionDays(s.uid, 90, `Set 90 Days (₹${cfg.price90DaysInr})`, 'set'),
                          `${s.email} set to 90 Days Pro (from today).`,
                          s,
                        )
                      }
                      title="Sets validity to 90 days from today (double-tap safe)"
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      90d
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runUserAction(
                          s.uid,
                          () => adminApproveSubscriptionDays(s.uid, 365, `Set 1 Year (₹${cfg.price365DaysInr})`, 'set'),
                          `${s.email} set to 1 Year Pro (from today).`,
                          s,
                        )
                      }
                      title="Sets validity to 365 days from today (double-tap safe)"
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      1 Yr
                    </button>

                    {ev.reason === 'pro_active' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runUserAction(
                            s.uid,
                            () => adminApproveSubscriptionDays(s.uid, 30, 'Extended +30 Days', 'extend'),
                            `Extended ${s.email} by +30 extra days.`,
                            s,
                          )
                        }
                        title="Add 30 extra days on top of remaining Pro days"
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold disabled:opacity-50"
                      >
                        +30d Add
                      </button>
                    )}

                    {(s.plan === 'pro' || ev.reason === 'pro_active' || ev.reason === 'pro_expired') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runUserAction(
                            s.uid,
                            async () => {
                              await adminRevertToTrialOrUnpaid(s.uid);
                            },
                            `Reverted ${s.email} back to ${s.trialStartedAtMs != null ? 'Trial / Expired' : 'Unpaid'}.`,
                            s,
                          )
                        }
                        title="Undo accidental Pro grant and return user to their 7-day trial or expired state"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {s.trialStartedAtMs != null ? 'Back to Trial' : 'Revoke Pro'}
                      </button>
                    )}

                    {s.paymentRequest?.requestStatus === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runUserAction(
                            s.uid,
                            () =>
                              adminRejectPaymentRequest(
                                s.uid,
                                'UTR payment not received yet. Please verify UTR and resubmit.',
                              ),
                            `Rejected UTR request for ${s.email}.`,
                            s,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runUserAction(
                          s.uid,
                          () =>
                            adminSetSubscriptionStatus(
                              s.uid,
                              s.status === 'blocked' ? 'active' : 'blocked',
                            ),
                          s.status === 'blocked'
                            ? `Unblocked ${s.email}.`
                            : `Blocked ${s.email}.`,
                          s,
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium disabled:opacity-50 ${
                        s.status === 'blocked'
                          ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {s.status === 'blocked' ? (
                        <>
                          <Unlock className="w-3.5 h-3.5" /> Unblock
                        </>
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5" /> Block
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {!loadingSubs && filteredSubs.length === 0 && (
            <div className="p-8 text-center text-xs text-slate-400">
              <Clock className="w-6 h-6 mx-auto mb-2 text-slate-300" />
              No matching users found in this filter.
            </div>
          )}
        </div>
      </div>
        </>
      )}
    </div>
  );
}
