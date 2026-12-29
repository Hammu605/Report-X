import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, FileText, Globe, ImagePlus, KeyRound, Percent, Printer, RefreshCw, ShieldCheck, Trash2, X } from 'lucide-react';
import { labApi } from '../../lib/api';
import { getCloudSyncSnapshot } from '../../lib/firebaseSync';
import { derivePartnerCode, getPartnerPortalUrl, syncRefererPartnerPortalProfile } from '../../lib/partnerPortalService';
import { expandLetterheadFilesWithPdfPages } from '../../lib/pdfLetterheadConverter';
import { AUTH_PORTAL_BASE_URL } from '../../shared/firebaseConfig';
import type { PartnerLetterheadFile, Referer, RefererType } from '../../shared/types';
import { EditableCombobox } from '../EditableCombobox';
import BufferedNumberInput from '../BufferedNumberInput';
import PartnerLetterheadPreview from './PartnerLetterheadPreview';

function parsePartnerLetterheadFiles(rawJson?: string, fallbackUrl?: string, fallbackLabel?: string): PartnerLetterheadFile[] {
  let list: PartnerLetterheadFile[] = [];
  if (rawJson && rawJson.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        list = parsed.filter((f) => f && typeof f.name === 'string');
      }
    } catch {
      list = [];
    }
  }
  const cleanUrl = (fallbackUrl ?? '').trim();
  if (list.length === 0 && cleanUrl) {
    list = [
      {
        id: 'legacy-primary',
        name: `${(fallbackLabel || 'Partner').trim()} Letterhead`,
        mimeType: cleanUrl.startsWith('data:application/pdf') ? 'application/pdf' : 'image/png',
        dataUrl: cleanUrl,
        addedAt: new Date().toISOString(),
      },
    ];
  }
  return list;
}

const REFERER_TYPES: readonly RefererType[] = [
  'Doctor',
  'Clinic',
  'Hospital',
  'Collection Center',
  'Diagnostic Lab',
  'Other',
];

const LETTERHEAD_CM_OPTIONS: ReadonlyArray<number> = Array.from(
  { length: 22 },
  (_, idx) => Number((idx * 0.5).toFixed(1)),
);

interface RefererEditorModalProps {
  open: boolean;
  initial: Referer | null;
  onClose: () => void;
  onSaved: (referer: Referer, toastMsg: string) => void;
}

export default function RefererEditorModal({
  open,
  initial,
  onClose,
  onSaved,
}: RefererEditorModalProps) {
  const [name, setName] = useState('');
  const [refererType, setRefererType] = useState<RefererType>('Doctor');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [clinic, setClinic] = useState('');
  const [address, setAddress] = useState('');
  const [commissionPercent, setCommissionPercent] = useState(0);
  const [notes, setNotes] = useState('');

  const [showNameInReport, setShowNameInReport] = useState(true);
  const [partnerPriceEnabled, setPartnerPriceEnabled] = useState(false);
  const [partnerDiscountPercent, setPartnerDiscountPercent] = useState(0);
  const [partnerLoginEnabled, setPartnerLoginEnabled] = useState(false);
  const [partnerBookingEnabled, setPartnerBookingEnabled] = useState(false);
  const [portalPasscode, setPortalPasscode] = useState('');
  const [letterheadEnabled, setLetterheadEnabled] = useState(false);
  const [letterheadDataUrl, setLetterheadDataUrl] = useState('');
  const [letterheadFiles, setLetterheadFiles] = useState<PartnerLetterheadFile[]>([]);
  const [letterheadHeaderCm, setLetterheadHeaderCm] = useState(3.5);
  const [letterheadFooterCm, setLetterheadFooterCm] = useState(2.0);

  const [saving, setSaving] = useState(false);
  const [convertingPdf, setConvertingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const cloud = getCloudSyncSnapshot();
  const previewPartnerCode = initial && cloud.user ? derivePartnerCode(cloud.user.uid, initial.id) : null;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopiedCode(false);
    setPortalPasscode('');
    if (initial) {
      setName(initial.name);
      setRefererType(initial.refererType ?? 'Doctor');
      setPhone(initial.phone);
      setEmail(initial.email ?? '');
      setClinic(initial.clinic);
      setAddress(initial.address ?? '');
      setCommissionPercent(initial.commissionPercent ?? 0);
      setNotes(initial.notes);
      setShowNameInReport(initial.showNameInReport !== false);
      setPartnerPriceEnabled(Boolean(initial.partnerPriceEnabled));
      setPartnerDiscountPercent(Number(initial.partnerDiscountPercent ?? 0));
      setPartnerLoginEnabled(Boolean(initial.partnerLoginEnabled));
      setPartnerBookingEnabled(Boolean(initial.partnerBookingEnabled));
      setLetterheadEnabled(Boolean(initial.letterheadEnabled));
      const parsedFiles = parsePartnerLetterheadFiles(
        initial.letterheadFilesJson,
        initial.letterheadDataUrl,
        initial.name || initial.clinic,
      );
      setLetterheadFiles(parsedFiles);
      const firstImage = parsedFiles.find((f) => f.mimeType.startsWith('image/') && f.dataUrl)?.dataUrl ?? '';
      setLetterheadDataUrl(initial.letterheadDataUrl || firstImage);
      setLetterheadHeaderCm(Number(initial.letterheadHeaderCm ?? 3.5));
      setLetterheadFooterCm(Number(initial.letterheadFooterCm ?? 2.0));
    } else {
      setName('');
      setRefererType('Doctor');
      setPhone('');
      setEmail('');
      setClinic('');
      setAddress('');
      setCommissionPercent(0);
      setNotes('');
      setShowNameInReport(true);
      setPartnerPriceEnabled(false);
      setPartnerDiscountPercent(0);
      setPartnerLoginEnabled(false);
      setPartnerBookingEnabled(false);
      setLetterheadEnabled(false);
      setLetterheadDataUrl('');
      setLetterheadFiles([]);
      setLetterheadHeaderCm(3.5);
      setLetterheadFooterCm(2.0);
    }
  }, [open, initial]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Referer / Organisation Name is required.');
      return;
    }
    if (partnerLoginEnabled && !email.trim()) {
      setError('Email is recommended / required when Partner Portal Login is enabled.');
      return;
    }
    if (partnerLoginEnabled && !initial?.partnerLoginEnabled && portalPasscode.trim().length < 4) {
      setError('Set an access passcode (minimum 4 characters) when enabling Partner Portal Login.');
      return;
    }

    setSaving(true);
    try {
      const saved = await labApi.upsertReferer({
        id: initial?.id,
        name: name.trim(),
        refererType,
        phone: phone.trim(),
        email: email.trim(),
        clinic: clinic.trim(),
        address: address.trim(),
        commissionPercent: Number(commissionPercent) || 0,
        notes: notes.trim(),
        showNameInReport,
        partnerPriceEnabled,
        partnerDiscountPercent: Math.min(100, Math.max(0, Number(partnerDiscountPercent) || 0)),
        partnerLoginEnabled,
        partnerBookingEnabled,
        letterheadEnabled,
        letterheadDataUrl: letterheadEnabled ? letterheadDataUrl : '',
        letterheadFilesJson: letterheadEnabled ? JSON.stringify(letterheadFiles) : '[]',
        letterheadHeaderCm,
        letterheadFooterCm,
      });

      let toastMsg = `Saved ${saved.name} (${saved.refererType || 'Doctor'}).`;
      if (saved.partnerLoginEnabled || saved.partnerBookingEnabled || saved.letterheadEnabled || initial?.partnerLoginEnabled) {
        const res = await syncRefererPartnerPortalProfile(saved, {
          passcode: portalPasscode.trim() || undefined,
          previousEmail: initial?.email,
        }).catch(() => ({ synced: false, partnerCode: undefined }));
        if (res.synced && res.partnerCode) {
          toastMsg = `Saved ${saved.name} • Portal synced (${saved.email || res.partnerCode})`;
        }
      }
      onSaved(saved, toastMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save referer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              {initial ? `Edit Referer — ${initial.name}` : 'Add Referer / Partner'}
            </h3>
            <p className="text-xs text-slate-500">
              Configure doctor/clinic/lab profile, report visibility, 3-mode partner pricing, letterhead rights &amp; portal booking
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          {/* Section 1: Basic Information */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">1. Basic Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Name * <span className="text-[11px] text-slate-400">(Person or Organisation)</span>
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Manoj Garg / City Diagnostic Collection"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Type *</label>
                <EditableCombobox
                  value={refererType}
                  onChange={(val) => setRefererType((val || 'Doctor') as RefererType)}
                  options={[...REFERER_TYPES]}
                  ariaLabel="Referer Type"
                  placeholder="Select or type category"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Commission (%)</label>
                <BufferedNumberInput
                  min={0}
                  max={100}
                  value={commissionPercent}
                  ariaLabel="Commission percent"
                  onValueChange={(n) => setCommissionPercent(n ?? 0)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Mobile</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone number"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@clinic.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Hospital / Clinic / City</label>
                <input
                  value={clinic}
                  onChange={(e) => setClinic(e.target.value)}
                  placeholder="Clinic or center label"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <div className="sm:col-span-7">
                <label className="block text-xs font-medium text-slate-600 mb-1">Address</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Full partner address"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional internal note"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Report Visibility & 3-Mode Partner Pricing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">2. Report Visibility</h4>
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showNameInReport}
                  onChange={(e) => setShowNameInReport(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">
                    Show Name in Printed Report ({showNameInReport ? 'Visible on report' : 'Hidden'})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Disable to omit this referer&apos;s name from patient PDF "Ref. By" header.
                  </div>
                </div>
              </label>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Percent className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">3. Partner Pricing</h4>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partnerPriceEnabled}
                    onChange={(e) => setPartnerPriceEnabled(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  {partnerPriceEnabled ? 'Enabled' : 'Disabled'}
                </label>
              </div>

              {partnerPriceEnabled ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="w-36">
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Discount Percentage (%)
                      </label>
                      <BufferedNumberInput
                        min={0}
                        max={100}
                        value={partnerDiscountPercent}
                        ariaLabel="Partner discount percent"
                        onValueChange={(n) =>
                          setPartnerDiscountPercent(Math.min(100, Math.max(0, n ?? 0)))
                        }
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm"
                      />
                    </div>
                    <div className="flex-1 text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
                      {partnerDiscountPercent > 0
                        ? `Applies ${partnerDiscountPercent}% off standard MRP in Registration & Partner Portal.`
                        : '0 = use fixed Partner Price configured on each Test Group / Package.'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-500">
                  Standard patient MRP will apply unless Partner Price is toggled manually at billing.
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Partner Portal Login, Booking & Custom Letterhead Rights */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-indigo-600" />
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  4. Partner Portal, Bookings &amp; Letterhead Rights
                </h4>
              </div>
              {previewPartnerCode && (partnerLoginEnabled || partnerBookingEnabled) && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(getPartnerPortalUrl(previewPartnerCode));
                    setCopiedCode(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Copy className="w-3 h-3" />
                  {copiedCode ? 'Copied Portal Link!' : `Code: ${previewPartnerCode}`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={partnerLoginEnabled}
                  onChange={(e) => {
                    setPartnerLoginEnabled(e.target.checked);
                    if (!e.target.checked) setPartnerBookingEnabled(false);
                  }}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">Enable Partner Login</div>
                  <div className="text-[11px] text-slate-500">Web portal sign-in for reports &amp; rates</div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 ${
                  partnerLoginEnabled ? 'cursor-pointer hover:bg-slate-50' : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!partnerLoginEnabled}
                  checked={partnerBookingEnabled}
                  onChange={(e) => setPartnerBookingEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800">Partner Booking</div>
                  <div className="text-[11px] text-slate-500">Submit orders + tube barcodes online</div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={letterheadEnabled}
                  onChange={(e) => setLetterheadEnabled(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div>
                  <div className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    Partner Letterhead Printing
                  </div>
                  <div className="text-[11px] text-slate-500">Allow partner custom letterhead PDF mode</div>
                </div>
              </label>
            </div>

            {partnerLoginEnabled && (
              <div className="p-3 rounded-lg bg-indigo-50/60 border border-indigo-200/80 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-indigo-950 mb-1 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" /> Partner Login Password *
                    </label>
                    <input
                      type="password"
                      value={portalPasscode}
                      onChange={(e) => setPortalPasscode(e.target.value)}
                      placeholder={
                        initial?.partnerLoginEnabled
                          ? 'Leave blank to keep existing password'
                          : 'Set min 4-character login password'
                      }
                      className="w-full px-3 py-1.5 border border-indigo-200 rounded-lg text-xs bg-white"
                    />
                  </div>
                  <div className="text-[11px] text-indigo-800 leading-relaxed">
                    Partner signs in on the website at{' '}
                    <strong>{AUTH_PORTAL_BASE_URL}/partner</strong> using their{' '}
                    <strong>Email ({email.trim() || 'set Email above'})</strong> + this Password.
                  </div>
                </div>
                {!cloud.user && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                    Sign in with Google in Settings so this Partner account is synced online for web portal login.
                  </div>
                )}
              </div>
            )}

            {letterheadEnabled && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100 items-start">
                <div className="lg:col-span-7 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Partner Letterhead Templates (Images &amp; PDF, A4 21 × 29.7 cm)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={convertingPdf}
                        onClick={async () => {
                          setError(null);
                          const picked = await labApi.pickLetterheadFiles();
                          if (!picked || picked.length === 0) return;
                          const hasPdf = picked.some(
                            (f) => f.mimeType === 'application/pdf' || /\.pdf$/i.test(f.name),
                          );
                          let finalFiles = picked;
                          if (hasPdf) {
                            setConvertingPdf(true);
                            try {
                              finalFiles = await expandLetterheadFilesWithPdfPages(picked);
                            } catch (pdfErr) {
                              setError(
                                pdfErr instanceof Error
                                  ? `PDF conversion failed: ${pdfErr.message}`
                                  : 'Failed to convert PDF letterhead pages.',
                              );
                            } finally {
                              setConvertingPdf(false);
                            }
                          }
                          setLetterheadFiles((prev) => {
                            const merged = [...prev, ...finalFiles];
                            if (!letterheadDataUrl) {
                              const firstImg = merged.find((f) => f.mimeType.startsWith('image/') && f.dataUrl);
                              if (firstImg) setLetterheadDataUrl(firstImg.dataUrl);
                            }
                            return merged;
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700"
                      >
                        {convertingPdf ? (
                          <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                        ) : (
                          <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        {convertingPdf ? 'Converting PDF...' : 'Upload Letterhead File(s)'}
                      </button>
                      {(letterheadDataUrl || letterheadFiles.length > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setLetterheadDataUrl('');
                            setLetterheadFiles([]);
                          }}
                          className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Clear all letterhead files"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {letterheadFiles.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {letterheadFiles.map((file) => {
                          const isImg = file.mimeType.startsWith('image/') && Boolean(file.dataUrl);
                          const isActive = isImg && letterheadDataUrl === file.dataUrl;
                          return (
                            <div
                              key={file.id}
                              className={`space-y-1.5 px-2.5 py-2 rounded-lg border text-xs ${
                                isActive
                                  ? 'border-blue-300 bg-blue-50/60'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  {isImg ? (
                                    <img
                                      src={file.dataUrl}
                                      alt={file.name}
                                      className="w-7 h-9 rounded border border-slate-200 object-cover shrink-0 bg-white"
                                    />
                                  ) : (
                                    <div className="w-7 h-9 rounded border border-rose-200 bg-rose-50 flex items-center justify-center shrink-0">
                                      <FileText className="w-3.5 h-3.5 text-rose-600" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <input
                                      value={file.name}
                                      aria-label={`Letterhead name ${file.name}`}
                                      onChange={(e) =>
                                        setLetterheadFiles((prev) =>
                                          prev.map((x) =>
                                            x.id === file.id ? { ...x, name: e.target.value } : x,
                                          ),
                                        )
                                      }
                                      className="w-full font-medium text-slate-800 text-xs bg-white/80 border border-transparent hover:border-slate-200 focus:border-blue-400 rounded px-1 py-0.5 outline-none"
                                    />
                                    <div className="text-[10px] text-slate-500 px-1">
                                      {isImg ? 'Image (Print & Portal Ready)' : 'PDF Document'}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isImg && (
                                    <button
                                      type="button"
                                      onClick={() => setLetterheadDataUrl(file.dataUrl)}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-semibold ${
                                        isActive
                                          ? 'bg-blue-600 text-white'
                                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                      }`}
                                    >
                                      {isActive && <CheckCircle2 className="w-3 h-3" />}
                                      {isActive ? 'Default' : 'Set Default'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const remaining = letterheadFiles.filter((x) => x.id !== file.id);
                                      setLetterheadFiles(remaining);
                                      if (isActive) {
                                        const nextImg = remaining.find(
                                          (x) => x.mimeType.startsWith('image/') && x.dataUrl,
                                        );
                                        setLetterheadDataUrl(nextImg?.dataUrl ?? '');
                                      }
                                    }}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                    title="Remove template"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              {isImg && (
                                <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-slate-200/70">
                                  {(
                                    [
                                      ['topMarginMm', 'Top mm', Math.round(letterheadHeaderCm * 10)],
                                      ['bottomMarginMm', 'Bot mm', Math.round(letterheadFooterCm * 10)],
                                      ['leftMarginMm', 'Left mm', 8],
                                      ['rightMarginMm', 'Right mm', 8],
                                    ] as const
                                  ).map(([key, label, fallback]) => (
                                    <label key={key} className="block text-[9px] font-semibold text-slate-500">
                                      {label}
                                      <BufferedNumberInput
                                        allowDecimal={false}
                                        min={0}
                                        max={120}
                                        value={file[key] ?? fallback}
                                        ariaLabel={`${file.name} ${label}`}
                                        onValueChange={(n) =>
                                          setLetterheadFiles((prev) =>
                                            prev.map((x) =>
                                              x.id === file.id ? { ...x, [key]: n ?? fallback } : x,
                                            ),
                                          )
                                        }
                                        className="mt-0.5 w-full px-1.5 py-0.5 border border-slate-200 rounded text-[11px] bg-white text-slate-800"
                                        showRequiredHint={false}
                                      />
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Header Height (cm)
                      </label>
                      <select
                        value={letterheadHeaderCm}
                        onChange={(e) => setLetterheadHeaderCm(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                      >
                        {LETTERHEAD_CM_OPTIONS.map((cm) => (
                          <option key={cm} value={cm}>
                            {cm.toFixed(1)} cm
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Footer Height (cm)
                      </label>
                      <select
                        value={letterheadFooterCm}
                        onChange={(e) => setLetterheadFooterCm(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                      >
                        {LETTERHEAD_CM_OPTIONS.map((cm) => (
                          <option key={cm} value={cm}>
                            {cm.toFixed(1)} cm
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <PartnerLetterheadPreview
                    letterheadDataUrl={letterheadDataUrl}
                    activeFileName={
                      letterheadFiles.find((f) => f.dataUrl === letterheadDataUrl)?.name ??
                      letterheadFiles[0]?.name
                    }
                    activeFileMimeType={
                      letterheadFiles.find((f) => f.dataUrl === letterheadDataUrl)?.mimeType ??
                      letterheadFiles[0]?.mimeType
                    }
                    headerCm={letterheadHeaderCm}
                    footerCm={letterheadFooterCm}
                    partnerName={name || clinic}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold shadow-sm"
            >
              {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              {saving ? 'Saving...' : initial ? 'Update Referer' : 'Create Referer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
