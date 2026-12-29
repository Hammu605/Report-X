import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Barcode,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ChevronsDown,
  ChevronsUp,
  Download,
  Edit3,
  FileText,
  Home,
  MessageCircle,
  MoreVertical,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  ShieldCheck,
  TestTube2,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import BufferedNumberInput from '../components/BufferedNumberInput';
import EditPatientModal from '../components/EditPatientModal';
import PrintPreviewModal, { type PreviewKind } from '../components/PrintPreviewModal';
import { labApi } from '../lib/api';
import { buildWhatsAppReportMessage } from '../lib/clinicalHelpers';
import { publishSingleVisitQrReport, scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR, formatDateShort, formatDateTimeShort } from '../lib/format';
import { sanitizeFilename } from '../shared/calculations';
import { QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { buildReportPrintHtml } from '../shared/printTemplates';
import { PAYMENT_MODE_OPTIONS } from '../shared/subscriptionHelpers';
import type {
  AuditLogEntry,
  LabSettings,
  PaymentMode,
  PrintLayoutMode,
  Referer,
  TestGroup,
  TestPackage,
  VisitDetail,
} from '../shared/types';

interface PatientDetailPageProps {
  visitId: string;
  onBack: () => void;
  onFillReport: (visitId: string) => void;
  onOpenVisit: (visitId: string) => void;
  initialPreviewKind?: PreviewKind | null;
}

export default function PatientDetailPage({
  visitId,
  onBack,
  onFillReport,
  onOpenVisit,
  initialPreviewKind = null,
}: PatientDetailPageProps) {
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [settings, setSettings] = useState<LabSettings | null>(null);
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [packages, setPackages] = useState<TestPackage[]>([]);
  const [referers, setReferers] = useState<Referer[]>([]);
  const [moreDetails, setMoreDetails] = useState(false);
  const [expandedTests, setExpandedTests] = useState<Record<string, boolean>>({});
  const [orderMenuId, setOrderMenuId] = useState<string | null>(null);
  const [saveDefaultLayout, setSaveDefaultLayout] = useState(false);

  const [previewKind, setPreviewKind] = useState<PreviewKind | null>(initialPreviewKind);

  useEffect(() => {
    if (initialPreviewKind) {
      setPreviewKind(initialPreviewKind);
    }
  }, [initialPreviewKind, visitId]);
  const [singleTestId, setSingleTestId] = useState<string | undefined>(undefined);

  const [payModal, setPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('Cash');
  const [payRefund, setPayRefund] = useState(false);
  const [payNote, setPayNote] = useState('');
  const [payError, setPayError] = useState<string | null>(null);

  const [addTestModal, setAddTestModal] = useState(false);
  const [addTab, setAddTab] = useState<'groups' | 'packages'>('groups');
  const [addSearch, setAddSearch] = useState('');
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditOpen, setAuditOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [d, s, g, pkgs, refs, logs] = await Promise.all([
        labApi.getPatientDetail(visitId),
        labApi.getSettings(),
        labApi.listTestGroups(),
        labApi.listPackages(),
        labApi.listReferers(),
        labApi.listAuditLogs({ entityId: visitId, limit: 25 }),
      ]);
      setDetail(d);
      setSettings(s);
      setGroups(g.filter((x) => x.active));
      setPackages(pkgs.filter((x) => x.active));
      setReferers(refs);
      setAuditLogs(logs);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load visit');
    }
  };

  useEffect(() => {
    load();
  }, [visitId]);

  if (!detail || !settings) {
    return <div className="p-8 text-sm text-slate-400">Loading patient visit...</div>;
  }

  const p = detail.patientSnapshot;
  const initials = p.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase() ?? '')
    .join('');

  const completedCount = detail.visitTests.filter((t) => t.status === 'completed').length;
  const collectedCount = detail.visitTests.filter((t) => t.sampleCollected).length;

  const handlePrintModeChange = async (mode: PrintLayoutMode) => {
    const updated = await labApi.updateVisitPrintMode(detail.id, mode);
    let current = updated;
    if (mode === 'back_to_back') {
      for (const vt of updated.visitTests) {
        if (vt.startOnNewPage) {
          current = await labApi.updateVisitTestPageBreak(detail.id, vt.id, false);
        }
      }
    }
    setDetail(current);
    if (saveDefaultLayout) {
      const nextSettings = await labApi.updateSettings({ printLayoutDefault: mode });
      setSettings(nextSettings);
      scheduleBackgroundSync();
    }
  };

  const handleToggleDividerPageBreak = async (idx: number) => {
    const target = detail.visitTests[idx];
    if (!target) return;
    if (detail.printMode === 'separate') {
      // Converting from Separate -> Custom Back-to-back preserving New Page on sibling tests except toggled divider
      let updated = await labApi.updateVisitPrintMode(detail.id, 'back_to_back');
      for (let i = 1; i < updated.visitTests.length; i++) {
        const vt = updated.visitTests[i];
        const wantNewPage = i !== idx;
        if (Boolean(vt.startOnNewPage) !== wantNewPage) {
          updated = await labApi.updateVisitTestPageBreak(detail.id, vt.id, wantNewPage);
        }
      }
      setDetail(updated);
      return;
    }
    const updated = await labApi.updateVisitTestPageBreak(detail.id, target.id, !target.startOnNewPage);
    setDetail(updated);
  };

  const handleReorderTest = async (
    visitTestId: string | null,
    direction: 'top' | 'up' | 'down' | 'bottom' | 'reset',
  ) => {
    setOrderMenuId(null);
    const updated = await labApi.reorderVisitTests(detail.id, visitTestId, direction);
    setDetail(updated);
  };

  const visitReferer = detail.refererId
    ? referers.find((r) => r.id === detail.refererId) ?? null
    : null;
  const hideRefererName = visitReferer?.showNameInReport === false;

  const handleDownloadAll = async () => {
    const html = buildReportPrintHtml(detail, settings, {
      letterhead: settings.letterheadDefault,
      showSignature: settings.showSignatureDefault,
      layout: detail.printMode,
      hideRefererName,
    });
    const res = await labApi.exportPdf(
      html,
      `${sanitizeFilename(`${p.fullName}-${p.uid}`)}.pdf`,
    );
    if (res.saved) setToast(`PDF saved to ${res.filePath}`);
  };

  const handleWhatsApp = async () => {
    const html = buildReportPrintHtml(detail, settings, {
      letterhead: settings.letterheadDefault,
      showSignature: settings.showSignatureDefault,
      layout: detail.printMode,
      hideRefererName,
    });
    const msg = buildWhatsAppReportMessage(
      { title: p.title, fullName: p.fullName, uid: p.uid, invoiceNo: detail.invoiceNo },
      settings.labName,
      settings.shareTemplatesJson,
      {
        reportToken: detail.reportToken,
        tests: detail.visitTests.map((vt) => vt.groupName).join(', '),
        total: String(detail.total),
        paid: String(detail.paidAmount),
        balance: String(detail.balance),
      },
    );
    const res = await labApi.shareWhatsApp(
      p.mobile,
      msg,
      html,
      `${sanitizeFilename(`${p.fullName}-${p.uid}`)}.pdf`,
    );
    setToast(`PDF saved (${res.pdfPath}) & WhatsApp opened.`);
  };

  const handleApproveAll = async () => {
    setError(null);
    try {
      await labApi.approveVisitTests(detail.id);
      await load();
      scheduleBackgroundSync();
      setToast('Completed tests signed & approved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    }
  };

  const handleCollectSamples = async () => {
    const uncollected = detail.visitTests.filter((t) => !t.sampleCollected).map((t) => t.id);
    if (uncollected.length === 0) return;
    await labApi.markSamplesCollected(uncollected);
    await load();
    scheduleBackgroundSync();
    setToast('All pending samples marked collected.');
  };

  const handleRecordPayment = async () => {
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setPayError('Enter a valid amount greater than 0.');
      return;
    }
    setPayError(null);
    try {
      const updated = await labApi.recordPayment(detail.id, {
        amount: amt,
        mode: payMode,
        isRefund: payRefund,
        note: payNote,
      });
      setDetail(updated);
      setPayModal(false);
      setPayAmount('');
      setPayNote('');
    } catch (e) {
      setPayError(e instanceof Error ? e.message : 'Payment failed.');
    }
  };

  const overpaid = Math.max(0, Math.round((detail.paidAmount - detail.total) * 100) / 100);

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" />
        Back to Patients
      </button>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex justify-between items-center">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Main Patient Banner + Status Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
              {initials || 'P'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900">
                  {p.title ? `${p.title} ` : ''}
                  {p.fullName}
                </h1>
                <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">#{p.uid}</span>
                {detail.isHomeCollection && (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold">
                    <Home className="w-3 h-3" /> Home Collection {detail.collectionSlot ? `(${detail.collectionSlot})` : ''}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                {p.age} {p.ageUnit} • {p.gender} • {detail.refererName || 'SELF'} • Registered {formatDateTimeShort(detail.visitDate)}
              </div>
              {moreDetails && (
                <div className="mt-2 text-xs text-slate-600 space-y-0.5 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  <div><strong>Mobile:</strong> {p.mobile || '-'} • <strong>Email:</strong> {p.email || '-'}</div>
                  <div><strong>Doctor:</strong> {detail.doctorName || '-'} • <strong>Care Of:</strong> {p.careOf || '-'}</div>
                  <div><strong>Address:</strong> {p.address || '-'}</div>
                  {detail.isHomeCollection && (
                    <div><strong>Collection Address:</strong> {detail.collectionAddress || p.address || '-'}</div>
                  )}
                </div>
              )}
              <div className="flex items-center gap-3 mt-1">
                <button
                  onClick={() => setMoreDetails((m) => !m)}
                  className="text-xs text-blue-600 font-medium inline-flex items-center gap-1"
                >
                  More details {moreDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={() => setEditModalOpen(true)}
                  className="text-xs text-slate-600 hover:text-blue-600 font-medium inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" /> Edit Details
                </button>
                <button
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="text-xs text-rose-600 hover:underline font-medium inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Delete Visit
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => onFillReport(detail.id)}
              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Fill Report
            </button>
            {detail.visitTests.some((t) => t.status === 'completed' && !t.approved) && (
              <button
                onClick={handleApproveAll}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-sm"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve All
              </button>
            )}
            <button
              onClick={handleDownloadAll}
              className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Download All
            </button>
            <button
              onClick={() => {
                setSingleTestId(undefined);
                setPreviewKind('report');
              }}
              className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              onClick={async () => {
                setError(null);
                if (!detail.reportToken || detail.reportToken.length < 10) {
                  setError('QR report token missing — reopen or re-register visit to generate a token.');
                  return;
                }
                try {
                  const published = await publishSingleVisitQrReport(detail.id);
                  const url = `${QR_PORTAL_BASE_URL}/?t=${detail.reportToken}`;
                  try {
                    await navigator.clipboard?.writeText(url);
                    setToast(
                      published
                        ? `Synced & copied QR link: ${url}`
                        : `Copied QR link (${url}) — sign in to Gmail in Settings to upload this report online.`,
                    );
                  } catch {
                    setToast(
                      published
                        ? `Published online at: ${url}`
                        : `QR URL ready (copy failed): ${url}`,
                    );
                  }
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Failed to publish QR report link');
                }
              }}
              title="Publish Online & Copy Scannable QR Report Link"
              className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-blue-50 text-blue-700 text-xs font-medium px-3 py-2 rounded-lg"
            >
              <QrCode className="w-3.5 h-3.5" />
              QR Link
            </button>
            <button
              onClick={handleWhatsApp}
              title="Share Report on WhatsApp"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-emerald-600"
            >
              <MessageCircle className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Step Status Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-5 pt-4 border-t border-slate-100 text-xs">
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-blue-600" /> Registered
            </div>
            <div className="text-slate-500 mt-0.5 pl-3.5">{formatDateTimeShort(detail.visitDate)}</div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <span className={`w-2 h-2 rounded-full ${collectedCount === detail.visitTests.length && detail.visitTests.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              Sample
            </div>
            <div className="text-slate-500 mt-0.5 pl-3.5">
              {collectedCount > 0 ? `${collectedCount} of ${detail.visitTests.length} collected` : 'Not recorded'}
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <span className={`w-2 h-2 rounded-full ${completedCount === detail.visitTests.length && detail.visitTests.length > 0 ? 'bg-blue-600' : 'bg-slate-300'}`} />
              Reports ready
            </div>
            <div className="text-slate-500 mt-0.5 pl-3.5">
              {completedCount} of {detail.visitTests.length} completed
            </div>
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <span
                className={`w-2 h-2 rounded-full ${
                  overpaid > 0 ? 'bg-amber-500' : detail.balance <= 0 ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              {overpaid > 0
                ? `Refund Due ${formatCurrencyINR(overpaid)}`
                : detail.balance <= 0
                  ? `Paid ${formatCurrencyINR(detail.paidAmount)}`
                  : `Due ${formatCurrencyINR(detail.balance)}`}
            </div>
            <div className="text-blue-600 mt-0.5 pl-3.5 font-medium">Invoice {detail.invoiceNo}</div>
          </div>
        </div>
      </div>

      {/* Content Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left: Reports List */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-slate-900 text-base">
                Test Reports <span className="text-slate-400 font-normal">({detail.visitTests.length})</span>
              </h2>
              {detail.printMode === 'back_to_back' &&
                detail.visitTests.slice(1).some((t) => t.startOnNewPage) && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    Custom
                  </span>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {detail.visitTests.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleReorderTest(null, 'reset')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  <RotateCcw className="w-3 h-3" /> Reset to registration order
                </button>
              )}
              <div className="flex flex-col items-end gap-1">
                <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50 text-xs">
                  <button
                    type="button"
                    onClick={() => handlePrintModeChange('back_to_back')}
                    className={`px-3 py-1 rounded-md font-medium ${
                      detail.printMode === 'back_to_back' &&
                      !detail.visitTests.slice(1).some((t) => t.startOnNewPage)
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    Back-to-back
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePrintModeChange('separate')}
                    className={`px-3 py-1 rounded-md font-medium ${
                      detail.printMode === 'separate' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    Separate
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveDefaultLayout}
                    onChange={async (e) => {
                      const nextVal = e.target.checked;
                      setSaveDefaultLayout(nextVal);
                      if (nextVal && settings) {
                        const updatedCfg = await labApi.updateSettings({
                          printLayoutDefault: detail.printMode,
                        });
                        setSettings(updatedCfg);
                        scheduleBackgroundSync();
                        setToast(
                          `Saved "${detail.printMode === 'back_to_back' ? 'Back-to-back' : 'Separate'}" as default print layout.`,
                        );
                      }
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>Save as default</span>
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {detail.visitTests.map((vt, idx) => {
              const isOpen = Boolean(expandedTests[vt.id]);
              const isNewPage = detail.printMode === 'separate' || Boolean(vt.startOnNewPage);
              return (
                <div key={vt.id}>
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => handleToggleDividerPageBreak(idx)}
                      title={
                        isNewPage
                          ? 'Click to continue on previous page'
                          : 'Click to insert page break before this test'
                      }
                      className="w-full group flex items-center justify-center my-2 py-0.5 text-[11px] text-slate-400 hover:text-blue-600 transition-colors cursor-pointer"
                    >
                      <span
                        className={`border-t flex-1 transition-colors ${
                          isNewPage
                            ? 'border-dashed border-slate-300 group-hover:border-blue-400'
                            : 'border-slate-200 group-hover:border-blue-400'
                        }`}
                      />
                      <span
                        className={`mx-2 px-2.5 py-0.5 rounded-full border font-medium transition-colors ${
                          isNewPage
                            ? 'bg-slate-50 border-slate-200 text-slate-600 group-hover:bg-blue-50 group-hover:border-blue-300 group-hover:text-blue-700'
                            : 'bg-white border-slate-200 text-slate-500 group-hover:bg-blue-50 group-hover:border-blue-300 group-hover:text-blue-700'
                        }`}
                      >
                        {isNewPage ? 'New page' : '↓ Continue'}
                      </span>
                      <span
                        className={`border-t flex-1 transition-colors ${
                          isNewPage
                            ? 'border-dashed border-slate-300 group-hover:border-blue-400'
                            : 'border-slate-200 group-hover:border-blue-400'
                        }`}
                      />
                    </button>
                  )}

                  <div className="border border-slate-200 rounded-xl p-3.5 relative">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">{vt.groupCode}</span>
                        <span className="font-semibold text-sm text-slate-900 truncate">{vt.groupName}</span>
                        {vt.reportType === 'PLAIN_TEXT' && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            Plain Text
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                            vt.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {vt.status === 'completed' ? 'Completed' : 'Pending'}
                        </span>
                        {vt.approved ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                            <ShieldCheck className="w-3 h-3" /> Signed
                          </span>
                        ) : vt.status === 'completed' ? (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                            Sign Pending
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {vt.status === 'completed' && !vt.approved && (
                          <button
                            onClick={async () => {
                              await labApi.approveVisitTests(detail.id, [vt.id]);
                              await load();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                        )}
                        {vt.approved && (
                          <button
                            onClick={async () => {
                              await labApi.unapproveVisitTest(detail.id, vt.id);
                              await load();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-amber-200 bg-amber-50 rounded-lg text-xs font-medium text-amber-700 hover:bg-amber-100"
                          >
                            <Unlock className="w-3 h-3" /> Unapprove
                          </button>
                        )}
                        <button
                          onClick={() => onFillReport(detail.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={() => {
                            setSingleTestId(vt.id);
                            setPreviewKind('report');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="w-3 h-3" /> Print
                        </button>
                        {detail.visitTests.length > 1 && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() => setOrderMenuId(orderMenuId === vt.id ? null : vt.id)}
                              title="Print order & page layout"
                              className="p-1.5 border border-slate-200 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                            {orderMenuId === vt.id && (
                              <div className="absolute right-0 mt-1 w-52 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30 text-xs">
                                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                  Print Order
                                </div>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleReorderTest(vt.id, 'top')}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ChevronsUp className="w-3.5 h-3.5" /> Move to top
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleReorderTest(vt.id, 'up')}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" /> Move up
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === detail.visitTests.length - 1}
                                  onClick={() => handleReorderTest(vt.id, 'down')}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" /> Move down
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === detail.visitTests.length - 1}
                                  onClick={() => handleReorderTest(vt.id, 'bottom')}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  <ChevronsDown className="w-3.5 h-3.5" /> Move to bottom
                                </button>
                                {idx > 0 && (
                                  <>
                                    <div className="my-1 border-t border-slate-100" />
                                    <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      Page Layout
                                    </div>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setOrderMenuId(null);
                                        if (!isNewPage) await handleToggleDividerPageBreak(idx);
                                      }}
                                      className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50"
                                    >
                                      <span>Start on new page</span>
                                      {isNewPage && <span className="text-blue-600 font-bold">✓</span>}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        setOrderMenuId(null);
                                        if (isNewPage) await handleToggleDividerPageBreak(idx);
                                      }}
                                      className="w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50"
                                    >
                                      <span>Continue from previous</span>
                                      {!isNewPage && <span className="text-blue-600 font-bold">✓</span>}
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                        <button
                          onClick={() => setExpandedTests((e) => ({ ...e, [vt.id]: !e[vt.id] }))}
                          className="p-1.5 text-slate-400 hover:text-slate-700"
                        >
                          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        {vt.reportType === 'PLAIN_TEXT' ? (
                          <div className="text-xs text-slate-700 space-y-2 bg-slate-50 rounded-lg p-3 border border-slate-100">
                            <div className="whitespace-pre-wrap leading-relaxed">
                              {vt.plainTextContent?.trim() || 'No narrative entered yet.'}
                            </div>
                            {vt.remarks?.trim() && (
                              <div className="pt-1.5 border-t border-slate-200 text-slate-600">
                                <span className="font-semibold">Remarks:</span> {vt.remarks}
                              </div>
                            )}
                          </div>
                        ) : (
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-slate-400">
                                <th className="pb-1">Parameter</th>
                                <th className="pb-1">Value</th>
                                <th className="pb-1">Unit</th>
                                <th className="pb-1">Reference</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                              {vt.results.map((r) => (
                                <tr key={r.id}>
                                  <td className="py-1.5 text-slate-700">{r.parameterName}</td>
                                  <td className={`py-1.5 font-semibold ${r.flag !== 'normal' ? 'text-rose-600' : 'text-slate-900'}`}>
                                    {r.value || '-'} {r.flag !== 'normal' ? `[${r.flag[0].toUpperCase()}]` : ''}
                                  </td>
                                  <td className="py-1.5 text-slate-500">{r.unit}</td>
                                  <td className="py-1.5 text-slate-500">{r.refDisplay}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Billing, Samples, Previous Visits */}
        <div className="space-y-4">
          {/* Billing */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">Billing</h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setAddTestModal(true)}
                  className="text-xs px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add Test
                </button>
                <button
                  onClick={() => setPreviewKind('receipt')}
                  className="text-xs px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1"
                >
                  <Receipt className="w-3 h-3" /> Receipt
                </button>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Invoice</span><span className="font-semibold text-blue-600">{detail.invoiceNo}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="text-slate-700">{formatCurrencyINR(detail.subtotal)}</span></div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-slate-500">Extra Discount</span>
                <div className="w-24">
                  <BufferedNumberInput
                    min={0}
                    value={detail.discount}
                    key={`disc-${detail.discount}`}
                    ariaLabel="Extra Discount"
                    onValueChange={async (next) => {
                      const safe = next === null ? 0 : Math.max(0, next);
                      if (safe !== detail.discount) {
                        setDetail(await labApi.updateVisitDiscount(detail.id, safe));
                      }
                    }}
                    className="w-full px-2 py-0.5 border border-slate-200 rounded text-right text-xs"
                    showRequiredHint={false}
                  />
                </div>
              </div>
              {((detail.taxAmount ?? 0) > 0 || (detail.taxMode && detail.taxMode !== 'exempt' && (detail.taxPercent ?? 0) > 0)) && (
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    GST ({detail.taxPercent ?? 0}% {detail.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})
                  </span>
                  <span className="text-slate-700">{formatCurrencyINR(detail.taxAmount ?? 0)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-slate-100"><span className="text-slate-700 font-semibold">Grand Total</span><span className="font-semibold text-slate-900">{formatCurrencyINR(detail.total)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Paid</span><span className="font-semibold text-emerald-600">{formatCurrencyINR(detail.paidAmount)}</span></div>
              <div className="flex justify-between">
                <span className="text-slate-500">{overpaid > 0 ? 'Refund Due' : 'Balance'}</span>
                <span className={`font-semibold ${overpaid > 0 ? 'text-amber-600' : detail.balance > 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                  {formatCurrencyINR(overpaid > 0 ? overpaid : detail.balance)}
                </span>
              </div>
            </div>

            {detail.billingItems.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                {detail.billingItems.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate pr-2">{b.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span>{formatCurrencyINR(b.netAmount)}</span>
                      <button
                        title="Remove item"
                        onClick={async () => {
                          const updated = await labApi.removeBillingItem(detail.id, b.id);
                          setDetail(updated);
                        }}
                        className="text-slate-300 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                setPayError(null);
                setPayAmount(String(overpaid > 0 ? overpaid : detail.balance > 0 ? detail.balance : ''));
                setPayRefund(overpaid > 0);
                setPayModal(true);
              }}
              className="w-full py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
            >
              Collect Payment / Refund
            </button>
          </div>

          {/* Samples */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">Samples</h3>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setPreviewKind('collection_slip')}
                  className="text-xs px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" /> Slip
                </button>
                <button
                  onClick={() => setPreviewKind('sticker')}
                  className="text-xs px-2 py-1 rounded border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <Barcode className="w-3.5 h-3.5" /> Sticker
                </button>
                <button
                  onClick={handleCollectSamples}
                  className="text-xs px-2.5 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 inline-flex items-center gap-1"
                >
                  <TestTube2 className="w-3.5 h-3.5" /> Collect
                </button>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              {detail.visitTests.map((vt) => (
                <div key={vt.id} className="flex items-center justify-between text-slate-600">
                  <span className="truncate pr-2">{vt.sampleType || vt.groupCode}</span>
                  <span className={vt.sampleCollected ? 'text-emerald-600 font-medium' : 'text-amber-600'}>
                    {vt.sampleCollected ? 'Collected' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Previous Visits */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 className="font-semibold text-slate-900 text-sm mb-2">Previous visits</h3>
            {detail.previousVisits.length === 0 ? (
              <div className="text-xs text-slate-400">First visit.</div>
            ) : (
              <div className="space-y-2">
                {detail.previousVisits.map((pv) => (
                  <button
                    key={pv.id}
                    onClick={() => onOpenVisit(pv.id)}
                    className="w-full text-left p-2 rounded-lg border border-slate-100 hover:bg-slate-50 text-xs"
                  >
                    <div className="flex justify-between font-medium text-slate-800">
                      <span>{pv.invoiceNo}</span>
                      <span>{formatDateShort(pv.visitDate)}</span>
                    </div>
                    <div className="text-slate-500 truncate mt-0.5">{pv.testNames.join(', ')}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Audit Trail */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <button
              onClick={() => setAuditOpen((o) => !o)}
              className="w-full flex items-center justify-between text-sm font-semibold text-slate-900"
            >
              <span>Audit History ({auditLogs.length})</span>
              {auditOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </button>
            {auditOpen && (
              <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto text-xs">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-2 rounded bg-slate-50 border border-slate-100">
                    <div className="font-mono font-semibold text-blue-700">{log.action}</div>
                    <div className="text-slate-700">{log.summary}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {log.actor} • {formatDateTimeShort(log.createdAt)}
                    </div>
                  </div>
                ))}
                {auditLogs.length === 0 && <div className="text-slate-400">No audit entries yet.</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collect Payment / Refund Modal */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Record Payment / Refund</h3>
              <button
                type="button"
                onClick={() => setPayModal(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {payError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{payError}</div>
            )}
            <div className="flex gap-2 text-xs">
              <button
                onClick={() => setPayRefund(false)}
                className={`flex-1 py-1.5 rounded-lg border font-medium ${!payRefund ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600'}`}
              >
                Payment
              </button>
              <button
                onClick={() => setPayRefund(true)}
                className={`flex-1 py-1.5 rounded-lg border font-medium ${payRefund ? 'bg-rose-600 text-white border-rose-600' : 'border-slate-200 text-slate-600'}`}
              >
                Refund
              </button>
            </div>
            <BufferedNumberInput
              min={0}
              required
              value={payAmount}
              ariaLabel="Payment amount"
              onValueChange={(_n, raw) => setPayAmount(raw)}
              placeholder="Amount"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
            <select
              value={payMode}
              onChange={(e) => setPayMode(e.target.value as PaymentMode)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {PAYMENT_MODE_OPTIONS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Note (optional)"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setPayModal(false)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">Cancel</button>
              <button onClick={handleRecordPayment} className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-medium">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Test / Package Modal */}
      {addTestModal && (() => {
        const q = addSearch.trim().toLowerCase();
        const filteredGroups = q
          ? groups.filter((g) =>
              [g.code, g.name, g.nameOnReport ?? '', g.category ?? '']
                .some((s) => s.toLowerCase().includes(q)),
            )
          : groups;
        const filteredPackages = q
          ? packages.filter((pkg) =>
              [pkg.code, pkg.name, pkg.description ?? '']
                .some((s) => s.toLowerCase().includes(q)),
            )
          : packages;
        return (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm">Add to Visit</span>
                <div className="inline-flex bg-slate-100 rounded p-0.5 text-xs">
                  <button onClick={() => setAddTab('groups')} className={`px-2 py-0.5 rounded ${addTab === 'groups' ? 'bg-white shadow-sm font-medium' : ''}`}>Tests</button>
                  <button onClick={() => setAddTab('packages')} className={`px-2 py-0.5 rounded ${addTab === 'packages' ? 'bg-white shadow-sm font-medium' : ''}`}>Packages</button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddTestModal(false);
                  setAddSearch('');
                }}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  autoFocus
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder={addTab === 'groups' ? 'Search test code or name...' : 'Search package code or name...'}
                  aria-label="Search tests to add"
                  className="w-full pl-8 pr-8 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                {addSearch && (
                  <button
                    type="button"
                    onClick={() => setAddSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {addTab === 'groups' && (
                filteredGroups.length > 0 ? (
                  filteredGroups.map((g) => {
                    const price = detail.partnerPriceApplied && g.partnerPrice > 0 ? g.partnerPrice : g.mrp;
                    return (
                      <button
                        key={g.id}
                        onClick={async () => {
                          const updated = await labApi.addBillingItem(detail.id, { kind: 'group', id: g.id, itemDiscount: 0 });
                          setDetail(updated);
                          setAddTestModal(false);
                          setAddSearch('');
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-blue-50 flex justify-between text-xs gap-2"
                      >
                        <span className="truncate"><strong className="text-blue-600">{g.code}</strong> — {g.name}</span>
                        <span className="font-semibold shrink-0">{formatCurrencyINR(price)}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className="px-4 py-8 text-center text-xs text-slate-400">
                    No matching tests found{addSearch.trim() ? ` for "${addSearch.trim()}"` : ''}.
                  </div>
                )
              )}
              {addTab === 'packages' && (
                filteredPackages.length > 0 ? (
                  filteredPackages.map((pkg) => {
                    const price = detail.partnerPriceApplied && pkg.partnerPrice > 0 ? pkg.partnerPrice : pkg.mrp;
                    return (
                      <button
                        key={pkg.id}
                        onClick={async () => {
                          const updated = await labApi.addBillingItem(detail.id, { kind: 'package', id: pkg.id, itemDiscount: 0 });
                          setDetail(updated);
                          setAddTestModal(false);
                          setAddSearch('');
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-blue-50 flex justify-between text-xs gap-2"
                      >
                        <span className="truncate"><strong className="text-purple-600">{pkg.code}</strong> — {pkg.name}</span>
                        <span className="font-semibold shrink-0">{formatCurrencyINR(price)}</span>
                      </button>
                    );
                  })
                ) : (
                  <div className="px-4 py-8 text-center text-xs text-slate-400">
                    No matching packages found{addSearch.trim() ? ` for "${addSearch.trim()}"` : ''}.
                  </div>
                )
              )}
            </div>
          </div>
        </div>
        );
      })()}

      {editModalOpen && (
        <EditPatientModal
          open={true}
          onClose={() => setEditModalOpen(false)}
          detail={detail}
          onSaved={async () => {
            await load();
            setToast('Patient & visit details updated.');
          }}
        />
      )}

      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">Delete Visit {detail.invoiceNo}?</h3>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Soft-deletes this visit, billing items, and results from dashboards and queues. Audit history is preserved.
            </p>
            {(detail.paidAmount > 0 || detail.visitTests.some((t) => t.approved)) && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                {detail.paidAmount > 0 && (
                  <div><strong>Payment Warning:</strong> {formatCurrencyINR(detail.paidAmount)} collected on this visit will be removed from revenue.</div>
                )}
                {detail.visitTests.some((t) => t.approved) && (
                  <div><strong>Signed Reports:</strong> This visit contains approved/signed test reports.</div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDeleteConfirmOpen(false)} className="px-3.5 py-1.5 text-xs border border-slate-200 rounded-lg">
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    await labApi.deleteVisit(detail.id);
                    setDeleteConfirmOpen(false);
                    onBack();
                  } catch (e) {
                    setDeleteConfirmOpen(false);
                    setError(e instanceof Error ? e.message : 'Failed to delete visit');
                  }
                }}
                className="px-4 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
              >
                Delete Visit
              </button>
            </div>
          </div>
        </div>
      )}

      {previewKind && (
        <PrintPreviewModal
          open={true}
          onClose={() => setPreviewKind(null)}
          kind={previewKind}
          detail={detail}
          settings={settings}
          visitReferer={visitReferer}
          singleTestId={singleTestId}
          onVisitUpdated={(updated) => setDetail(updated)}
          onSettingsChange={(next) => setSettings(next)}
        />
      )}
    </div>
  );
}
