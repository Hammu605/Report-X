import { useMemo } from 'react';
import { QrCode, Receipt, RefreshCw, Save } from 'lucide-react';
import BufferedNumberInput from '../BufferedNumberInput';
import { getSamplePreviewVisit } from '../../lib/pageSetupPreview';
import { QR_PORTAL_BASE_URL } from '../../shared/firebaseConfig';
import { buildQrPortalReportHtml, buildReceiptPrintHtml } from '../../shared/printTemplates';
import { DEFAULT_ACCEPTED_PAYMENT_METHODS } from '../../shared/subscriptionHelpers';
import type { LabSettings, ReceiptFormat, TaxMode } from '../../shared/types';

interface BillingQrSectionProps {
  tab: 'gst' | 'payment-qr' | 'qr-portal';
  settings: LabSettings;
  setSettings: React.Dispatch<React.SetStateAction<LabSettings | null>>;
  saving: boolean;
  onSave: () => Promise<void>;
}

function clampGstPercent(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(100, Math.max(0, val));
}

export default function BillingQrSection({
  tab,
  settings,
  setSettings,
  saving,
  onSave,
}: BillingQrSectionProps) {
  const receiptPreviewHtml = useMemo(
    () => buildReceiptPrintHtml(getSamplePreviewVisit(false), settings, settings.receiptFormatDefault),
    [settings],
  );

  const qrPreviewHtml = useMemo(
    () => buildQrPortalReportHtml(getSamplePreviewVisit(false), settings),
    [settings],
  );

  if (tab === 'gst') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">GST &amp; Tax Settings</h2>
              <p className="text-xs text-slate-500">
                Configure optional GST calculation and GSTIN display on patient invoices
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
            Save GST Settings
          </button>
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
          Enable Tax / GST on Bills &amp; Receipts
        </label>

        {settings.taxEnabled && settings.taxMode === 'exempt' && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
            Tax Mode is currently Exempt — select Exclusive or Inclusive to apply GST to new registrations.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Tax Mode</label>
            <select
              value={settings.taxMode ?? 'exempt'}
              onChange={(e) => setSettings((s) => (s ? { ...s, taxMode: e.target.value as TaxMode } : s))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="exempt">Exempt (No Tax)</option>
              <option value="exclusive">Exclusive (Add on top)</option>
              <option value="inclusive">Inclusive (Included in MRP)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GST %</label>
            <BufferedNumberInput
              min={0}
              max={100}
              value={settings.gstPercent ?? 0}
              ariaLabel="GST percent"
              onValueChange={(n) =>
                setSettings((s) => (s ? { ...s, gstPercent: clampGstPercent(n ?? 0) } : s))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">GSTIN</label>
            <input
              value={settings.gstin ?? ''}
              onChange={(e) => setSettings((s) => (s ? { ...s, gstin: e.target.value.toUpperCase() } : s))}
              placeholder="e.g., 06ABCDE1234F1Z5"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">State Name</label>
            <input
              value={settings.stateName ?? ''}
              onChange={(e) => setSettings((s) => (s ? { ...s, stateName: e.target.value } : s))}
              placeholder="e.g., Haryana"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>
    );
  }

  if (tab === 'payment-qr') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Receipt UPI Payment QR &amp; Bank Details</h2>
              <p className="text-xs text-slate-500">
                Printed receipts show your lab UPI payment QR for the bill due amount + IFSC bank details
              </p>
            </div>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Payment Settings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Default Receipt Paper Size</label>
              <select
                value={settings.receiptFormatDefault}
                onChange={(e) =>
                  setSettings((s) => (s ? { ...s, receiptFormatDefault: e.target.value as ReceiptFormat } : s))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="a4">A4 Full Page</option>
                <option value="a5">A5 Half Page</option>
                <option value="80mm">80mm Thermal</option>
                <option value="58mm">58mm Thermal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Lab UPI ID (For Bills)</label>
              <input
                value={settings.paymentUpiId ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, paymentUpiId: e.target.value } : s))}
                placeholder="e.g., krishnalab@okaxis"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">UPI Payee Name</label>
              <input
                value={settings.paymentUpiName ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, paymentUpiName: e.target.value } : s))}
                placeholder={settings.labName}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Bank Name</label>
              <input
                value={settings.bankName ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, bankName: e.target.value } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Account Holder Name</label>
              <input
                value={settings.bankAccountHolder ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, bankAccountHolder: e.target.value } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Account Number</label>
              <input
                value={settings.bankAccountNumber ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, bankAccountNumber: e.target.value } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">IFSC Code</label>
              <input
                value={settings.bankIfsc ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, bankIfsc: e.target.value.toUpperCase() } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Branch</label>
              <input
                value={settings.bankBranch ?? ''}
                onChange={(e) => setSettings((s) => (s ? { ...s, bankBranch: e.target.value } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Accepted Payment Methods</label>
              <input
                value={settings.acceptedPaymentMethods ?? DEFAULT_ACCEPTED_PAYMENT_METHODS}
                onChange={(e) => setSettings((s) => (s ? { ...s, acceptedPaymentMethods: e.target.value } : s))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Live Receipt &amp; Bill Preview</h3>
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 h-[440px]">
            <iframe
              title="Receipt Preview"
              srcDoc={receiptPreviewHtml}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
      </div>
    );
  }

  // QR Report Portal Viewer Settings Tab
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">QR Patient Report Portal Settings</h2>
              <p className="text-xs text-slate-500">
                Control what elements appear when patients scan report QR codes on {QR_PORTAL_BASE_URL}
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
            Save QR Settings
          </button>
        </div>

        <label className="flex items-center gap-2.5 p-3 rounded-lg border border-blue-200 bg-blue-50/40 text-xs font-semibold text-blue-900 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.showQrCode}
            onChange={(e) => setSettings((s) => (s ? { ...s, showQrCode: e.target.checked } : s))}
          />
          Enable Scannable QR Code on Printed Reports &amp; Receipts
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            ['qrIncludeHeader', 'Show Lab Letterhead / Header on QR Scan', true],
            ['qrShowSignature', 'Show Doctor Signature on QR Scan', true],
            ['qrShowTechSignature', 'Show D.M.L.T. / Technician Signatory', true],
            ['qrShowWatermark', 'Show Watermark on QR PDF', false],
            ['qrShowBarcode', 'Show Patient Barcode', true],
            ['qrShowPatientQr', 'Show Verification QR Badge', true],
            ['qrShowTimes', 'Show Collected / Reported Times', true],
            ['qrShowTestMethod', 'Show Test Methods', true],
            ['qrShowFooter', 'Show Footer Disclaimer Text', true],
          ].map(([key, label, defVal]) => {
            const k = key as keyof LabSettings;
            const checked = (settings[k] as boolean | undefined) ?? (defVal as boolean);
            return (
              <label
                key={key as string}
                className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={Boolean(checked)}
                  onChange={(e) => setSettings((s) => (s ? { ...s, [k]: e.target.checked } : s))}
                />
                <span className="text-slate-700 font-medium">{label as string}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">Live QR Scan Portal Preview</h3>
        <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50 h-[440px]">
          <iframe title="QR Report Preview" srcDoc={qrPreviewHtml} className="w-full h-full border-0 bg-white" />
        </div>
      </div>
    </div>
  );
}
