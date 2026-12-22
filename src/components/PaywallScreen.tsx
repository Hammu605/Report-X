import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { renderQrSvg } from '../shared/codes';
import { buildUpiPaymentUri, getBillingPlanOptions } from '../shared/subscriptionHelpers';
import type { SubscriptionRuntimeState } from '../shared/subscriptionTypes';
import { signOutCloud, type CloudUserInfo } from '../lib/firebaseSync';
import { submitUpiPaymentRequest } from '../lib/subscriptionService';

interface PaywallScreenProps {
  user: CloudUserInfo;
  subState: SubscriptionRuntimeState;
  allowDismissToTrial?: boolean;
  onDismissToTrial?: () => void;
  onRefreshSubscription: () => Promise<void>;
}

export default function PaywallScreen({
  user,
  subState,
  allowDismissToTrial = false,
  onDismissToTrial,
  onRefreshSubscription,
}: PaywallScreenProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<'30d' | '90d' | '365d'>('30d');
  const [utr, setUtr] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cfg = subState.billingConfig;
  const sub = subState.record;
  const plans = getBillingPlanOptions(cfg);
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) ?? plans[0];
  const price = selectedPlan.priceInr;
  const upiUri = buildUpiPaymentUri(cfg, user.email, price);
  let qrDataUrl: string | null = null;
  if (upiUri) {
    try {
      qrDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderQrSvg(upiUri, 176))}`;
    } catch {
      qrDataUrl = null;
    }
  }

  const headingByReason = () => {
    if (allowDismissToTrial && subState.access.allowed) {
      return `Upgrade Report-X Pro (${subState.access.daysRemaining} day(s) left in Free Trial)`;
    }
    switch (subState.access.reason) {
      case 'blocked':
        return 'Account Access Suspended';
      case 'device_limit':
        return 'Free Trial Limit Reached on This PC (Max 2 Gmail IDs)';
      case 'pro_expired':
        return 'Monthly Subscription Expired';
      case 'unverified':
        return 'Subscription Verification Required';
      default:
        return 'Your 7-Day Free Trial Has Ended';
    }
  };

  const handleCopyUpi = async () => {
    if (!cfg.upiId) return;
    try {
      await navigator.clipboard?.writeText(cfg.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setToast(null);
    setSubmitting(true);
    try {
      await submitUpiPaymentRequest(user.uid, utr, price, note, selectedPlan.days);
      setUtr('');
      setNote('');
      setToast('UTR submitted! Admin verification ke baad "Check Approval Status" par click karein.');
      await onRefreshSubscription();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment reference');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefresh = async () => {
    setError(null);
    setRefreshing(true);
    try {
      await onRefreshSubscription();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Top Banner */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
              {subState.access.reason === 'blocked' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div>
              <h1 className="text-base font-bold">{headingByReason()}</h1>
              <p className="text-xs text-slate-300">
                Signed in as <span className="font-semibold text-white">{user.email}</span>
                {sub?.deviceLabel ? ` • PC: ${sub.deviceLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {allowDismissToTrial && subState.access.allowed && onDismissToTrial && (
              <button
                type="button"
                onClick={onDismissToTrial}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Back to App
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                signOutCloud().catch((err) =>
                  setError(err instanceof Error ? err.message : 'Sign-out failed'),
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Left Column: UPI QR + Plan Details */}
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                  Choose Report-X Pro Plan
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-xs font-bold">
                  <Sparkles className="w-3 h-3" /> ₹{price.toLocaleString('en-IN')} / {selectedPlan.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {plans.map((pl) => {
                  const active = pl.id === selectedPlan.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setSelectedPlanId(pl.id)}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        active
                          ? 'bg-blue-600 border-blue-700 text-white shadow-sm'
                          : 'bg-white border-blue-200 text-slate-700 hover:bg-blue-100/60'
                      }`}
                    >
                      <div className={`text-[11px] font-semibold ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                        {pl.label}
                      </div>
                      <div className="text-sm font-bold">₹{pl.priceInr.toLocaleString('en-IN')}</div>
                    </button>
                  );
                })}
              </div>

              <ul className="space-y-1 text-[11px] text-slate-700">
                <li>• Unlimited Patients, Billing &amp; Lab Reports</li>
                <li>• Multi-PC Cloud Sync + Scannable Patient QR Portal</li>
                <li>• Custom Letterhead, Watermarks &amp; WhatsApp PDF</li>
              </ul>
            </div>

            {qrDataUrl ? (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center text-center space-y-3">
                <img
                  src={qrDataUrl}
                  alt="UPI Payment QR"
                  className="w-44 h-44 rounded-lg border border-slate-200 bg-white p-1.5"
                />
                <div className="w-full space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">{cfg.payeeName}</div>
                  <div className="flex items-center justify-center gap-2">
                    <code className="px-2.5 py-1 rounded bg-white border border-slate-200 text-xs font-mono text-slate-900">
                      {cfg.upiId}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                    >
                      <Copy className="w-3 h-3" /> {copiedUpi ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed pt-1">
                    {cfg.instructions}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs space-y-1.5">
                <div className="font-semibold">UPI ID Not Configured Yet</div>
                <p>
                  Admin ne abhi UPI QR set nahi kiya hai. Payment details ke liye Admin se sampark karein, ya payment ke baad apna UTR reference submit karein.
                </p>
              </div>
            )}

            {cfg.supportPhone && (
              <div className="flex items-center gap-2 text-xs text-slate-600 px-1">
                <Phone className="w-3.5 h-3.5 text-emerald-600" />
                <span>Support / WhatsApp: <strong>{cfg.supportPhone}</strong></span>
              </div>
            )}
          </div>

          {/* Right Column: Submit UTR + Verification Status */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {subState.access.reason === 'blocked' && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    This account has been suspended by Admin. Submitting a payment will not automatically unblock a suspended account — contact Admin directly.
                  </span>
                </div>
              )}

              {subState.error && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{subState.error}</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {toast && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{toast}</span>
                </div>
              )}

              {sub?.paymentRequest && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                    sub.paymentRequest.requestStatus === 'pending'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : sub.paymentRequest.requestStatus === 'rejected'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Last UTR Request: {sub.paymentRequest.requestStatus.toUpperCase()}
                  </div>
                  <div>
                    UTR: <span className="font-mono font-bold">{sub.paymentRequest.utr}</span> • ₹
                    {sub.paymentRequest.amountInr}
                  </div>
                  {sub.paymentRequest.adminReply && (
                    <div className="text-[11px] opacity-90">Note: {sub.paymentRequest.adminReply}</div>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmitUtr} className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span>Submit Payment Verification (₹{price.toLocaleString('en-IN')} • {selectedPlan.label})</span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    12-Digit UPI UTR / Transaction Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={utr}
                    onChange={(e) => setUtr(e.target.value)}
                    placeholder="e.g. 435612987654"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Lab / Sender Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. City Pathology, paid via PhonePe"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || !utr.trim()}
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold shadow-sm"
                >
                  {submitting ? 'Submitting UTR...' : 'Submit Payment for Approval'}
                </button>
              </form>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefresh}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Checking Server...' : 'Check Approval Status / Unlock App'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
