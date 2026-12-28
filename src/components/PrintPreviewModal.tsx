import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CloudOff, Copy, Download, Printer, QrCode, RefreshCw, Scissors, Share2, Sliders, X, ZoomIn, ZoomOut } from 'lucide-react';
import PageSetupPage from '../pages/PageSetupPage';
import { labApi } from '../lib/api';
import { publishVisitQrReportFromPreview } from '../lib/firebaseSync';
import { ZOOM_LEVELS, clampZoomPercent } from '../lib/pageSetupPreview';
import { QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { sanitizeFilename } from '../shared/calculations';
import { parseLetterheadTemplates } from '../shared/templates/helpers';
import {
  buildBatchReportPrintHtml,
  buildCollectionSlipHtml,
  buildReceiptPrintHtml,
  buildReportPrintHtml,
  buildSampleStickerHtml,
  resolvePrintableTests,
} from '../shared/printTemplates';
import type {
  LabLetterheadTemplate,
  LabSettings,
  PrintLayoutMode,
  ReceiptFormat,
  Referer,
  ReportLetterheadMode,
  VisitDetail,
  VisitTestDetail,
} from '../shared/types';

export type PreviewKind = 'report' | 'receipt' | 'sticker' | 'collection_slip' | 'batch';

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  kind: PreviewKind;
  detail: VisitDetail;
  settings: LabSettings;
  visitReferer?: Referer | null;
  singleTestId?: string;
  stickerTests?: VisitTestDetail[];
  batchDetails?: VisitDetail[];
  onSettingsChange?: (next: LabSettings) => void;
  onVisitUpdated?: (visit: VisitDetail) => void;
}

function isMasterWatermarkEnabled(s: LabSettings): boolean {
  return s.watermarkMode !== undefined ? s.watermarkMode !== 'off' : Boolean(s.watermarkEnabled);
}

function resolveInitialSelection(s: LabSettings): {
  mode: ReportLetterheadMode;
  letterheadId: string | null;
} {
  const templates = parseLetterheadTemplates(s);
  if (templates.length > 0) {
    return { mode: 'lab', letterheadId: templates[0].id };
  }
  return { mode: 'designed', letterheadId: null };
}

export default function PrintPreviewModal({
  open,
  onClose,
  kind,
  detail,
  settings,
  visitReferer,
  singleTestId,
  stickerTests,
  batchDetails,
  onSettingsChange,
  onVisitUpdated,
}: PrintPreviewModalProps) {
  const [activeVisit, setActiveVisit] = useState<VisitDetail>(detail);
  const [activeSettings, setActiveSettings] = useState<LabSettings>(settings);
  const initialSel = resolveInitialSelection(settings);
  const [letterheadMode, setLetterheadMode] = useState<ReportLetterheadMode>(initialSel.mode);
  const [selectedLetterheadId, setSelectedLetterheadId] = useState<string | null>(initialSel.letterheadId);
  const letterheadTemplates = useMemo<LabLetterheadTemplate[]>(
    () => parseLetterheadTemplates(activeSettings),
    [activeSettings],
  );
  const activeLetterheadTemplate = useMemo(
    () =>
      letterheadMode === 'lab'
        ? letterheadTemplates.find((t) => t.id === selectedLetterheadId) ?? letterheadTemplates[0] ?? null
        : null,
    [letterheadMode, letterheadTemplates, selectedLetterheadId],
  );
  const [showSignature, setShowSignature] = useState(
    initialSel.mode === 'designed' ? settings.showSignatureDefault : false,
  );
  const showWatermark = isMasterWatermarkEnabled(activeSettings);
  const [layout, setLayout] = useState<PrintLayoutMode>(detail.printMode ?? 'separate');
  const [perVisitLayout, setPerVisitLayout] = useState(kind === 'batch');
  const [includePending, setIncludePending] = useState(false);
  const [receiptFormat, setReceiptFormat] = useState<ReceiptFormat>(settings.receiptFormatDefault);
  const [zoom, setZoom] = useState(100);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [updatingPageBreakId, setUpdatingPageBreakId] = useState<string | null>(null);
  const [qrSyncStatus, setQrSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const [linkCopied, setLinkCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveVisit(detail);
  }, [detail]);

  useEffect(() => {
    setLayout(detail.printMode ?? 'separate');
  }, [detail.id]);

  useEffect(() => {
    setActiveSettings(settings);
    const nextSel = resolveInitialSelection(settings);
    setLetterheadMode(nextSel.mode);
    setSelectedLetterheadId(nextSel.letterheadId);
    setShowSignature(nextSel.mode === 'designed' ? settings.showSignatureDefault : false);
    setReceiptFormat(settings.receiptFormatDefault);
  }, [settings]);

  const effectiveShowSignature = letterheadMode === 'lab' ? false : showSignature;

  const partnerPrintExtras = useMemo(
    () => ({
      letterheadMode,
      selectedLetterheadId: activeLetterheadTemplate?.id,
      customLetterheadDataUrl: activeLetterheadTemplate?.imageDataUrl,
      customHeaderHeightMm: activeLetterheadTemplate?.topMarginMm,
      customFooterHeightMm: activeLetterheadTemplate?.bottomMarginMm,
      customLeftMarginMm: activeLetterheadTemplate?.leftMarginMm,
      customRightMarginMm: activeLetterheadTemplate?.rightMarginMm,
      hideRefererName: visitReferer?.showNameInReport === false,
      showDepartmentHeader: activeSettings.showDepartmentHeader ?? true,
    }),
    [letterheadMode, activeLetterheadTemplate, visitReferer?.showNameInReport, activeSettings.showDepartmentHeader],
  );

  // Publish live preview choices (exact named reference letterhead OR Invoice Designed + margins/layout) to QR portal
  const syncLiveQrSnapshot = async (waitForResult = false) => {
    if (kind !== 'report' && kind !== 'batch') return;
    setQrSyncStatus('syncing');
    const previewOpts = {
      letterhead: true,
      letterheadMode,
      selectedLetterheadId: activeLetterheadTemplate?.id,
      customLetterheadDataUrl: activeLetterheadTemplate?.imageDataUrl,
      customHeaderHeightMm: activeLetterheadTemplate?.topMarginMm,
      customFooterHeightMm: activeLetterheadTemplate?.bottomMarginMm,
      customLeftMarginMm: activeLetterheadTemplate?.leftMarginMm,
      customRightMarginMm: activeLetterheadTemplate?.rightMarginMm,
      showSignature: effectiveShowSignature,
      showDoctorSignature: effectiveShowSignature,
      showTechSignature: effectiveShowSignature,
      showWatermark,
      layout,
      includePending,
      singleTestId: kind === 'report' ? singleTestId : undefined,
      showDepartmentHeader: activeSettings.showDepartmentHeader ?? true,
      hideRefererName: visitReferer?.showNameInReport === false,
    };
    const run = publishVisitQrReportFromPreview(activeVisit.id, activeSettings, previewOpts, activeVisit)
      .then((ok) => {
        setQrSyncStatus(ok ? 'synced' : 'offline');
      })
      .catch(() => {
        setQrSyncStatus('offline');
      });
    if (waitForResult) {
      await run;
    }
  };

  useEffect(() => {
    if (!open || (kind !== 'report' && kind !== 'batch')) return;
    const timer = setTimeout(() => {
      void syncLiveQrSnapshot(false);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, activeVisit, activeSettings, letterheadMode, activeLetterheadTemplate?.id, effectiveShowSignature, showWatermark, layout, includePending, singleTestId]);

  const html = useMemo(() => {
    if (kind === 'receipt') {
      return buildReceiptPrintHtml(activeVisit, activeSettings, receiptFormat);
    }
    if (kind === 'sticker') {
      return buildSampleStickerHtml(activeVisit, stickerTests ?? activeVisit.visitTests, activeSettings);
    }
    if (kind === 'collection_slip') {
      return buildCollectionSlipHtml(activeVisit, activeSettings);
    }
    if (kind === 'batch') {
      return buildBatchReportPrintHtml(batchDetails && batchDetails.length > 0 ? batchDetails : [activeVisit], activeSettings, {
        letterhead: true,
        showSignature: effectiveShowSignature,
        showWatermark,
        layout,
        perVisitLayout,
        includePending,
        ...partnerPrintExtras,
      });
    }
    return buildReportPrintHtml(activeVisit, activeSettings, {
      letterhead: true,
      showSignature: effectiveShowSignature,
      showWatermark,
      layout,
      includePending,
      singleTestId,
      ...partnerPrintExtras,
    });
  }, [kind, activeVisit, batchDetails, activeSettings, receiptFormat, stickerTests, effectiveShowSignature, showWatermark, layout, perVisitLayout, includePending, singleTestId, partnerPrintExtras]);

  if (!open) return null;

  const baseName =
    kind === 'receipt'
      ? `${activeVisit.invoiceNo}-${receiptFormat}`
      : kind === 'sticker'
        ? `${activeVisit.patientSnapshot.uid}-labels`
        : kind === 'collection_slip'
          ? `${activeVisit.invoiceNo}-collection-slip`
          : kind === 'batch'
            ? `Batch_Reports_${batchDetails?.length ?? 1}`
            : `${activeVisit.patientSnapshot.fullName}-${activeVisit.patientSnapshot.uid}`;
  const suggestedName = `${sanitizeFilename(baseName)}.pdf`;

  const handlePrint = async () => {
    setBusy(true);
    setFeedback(null);
    setError(null);
    try {
      void syncLiveQrSnapshot(false);
      const res = await labApi.printHtml(html, { silent: false });
      if (!res.success && res.failureReason && res.failureReason !== 'cancelled') {
        setError(`Print failed: ${res.failureReason}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Print error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setBusy(true);
    setFeedback(null);
    setError(null);
    try {
      void syncLiveQrSnapshot(false);
      const res = await labApi.exportPdf(html, suggestedName);
      if (res.saved) {
        setFeedback(`Saved PDF: ${res.filePath}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF export error');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePageBreak = async (vt: VisitTestDetail) => {
    if (updatingPageBreakId) return;
    setUpdatingPageBreakId(vt.id);
    setError(null);
    try {
      const updated = await labApi.updateVisitTestPageBreak(
        activeVisit.id,
        vt.id,
        !vt.startOnNewPage,
      );
      setActiveVisit(updated);
      onVisitUpdated?.(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update page break');
    } finally {
      setUpdatingPageBreakId(null);
    }
  };

  const shortShareUrl = activeVisit.reportToken
    ? `${QR_PORTAL_BASE_URL}/?t=${activeVisit.reportToken}`
    : '';

  const handleCopyShareLink = async () => {
    if (!shortShareUrl) return;
    setError(null);
    try {
      await syncLiveQrSnapshot(false);
      await navigator.clipboard?.writeText(shortShareUrl);
      setLinkCopied(true);
      setFeedback(`Copied short QR link: ${shortShareUrl}`);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setFeedback(`Short QR link: ${shortShareUrl}`);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!shortShareUrl) return;
    await syncLiveQrSnapshot(false);
    const patientName = `${activeVisit.patientSnapshot.title ? `${activeVisit.patientSnapshot.title} ` : ''}${activeVisit.patientSnapshot.fullName}`.trim();
    const msg = `Hello ${patientName}, view & download your ${activeSettings.labName || 'Report-X'} lab report here:\n${shortShareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: `${patientName} - Lab Report`, text: msg, url: shortShareUrl });
        return;
      } catch {
        // user cancelled or unavailable -> fallback to WhatsApp link
      }
    }
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const relevantVisits =
    kind === 'batch' && batchDetails && batchDetails.length > 0 ? batchDetails : [activeVisit];
  const hasPending = relevantVisits.some((v) => v.visitTests.some((t) => t.status === 'pending'));
  const printedTests = relevantVisits.flatMap((v) =>
    resolvePrintableTests(v, { singleTestId: kind === 'report' ? singleTestId : undefined, includePending }),
  );
  const hasUnapproved =
    (kind === 'report' || kind === 'batch') &&
    activeSettings.showDraftWatermark !== false &&
    printedTests.some((t) => !t.approved);
  const printableSingleTests = resolvePrintableTests(activeVisit, { includePending });
  const showPageBreakStrip =
    kind === 'report' &&
    !singleTestId &&
    !(batchDetails && batchDetails.length > 1) &&
    layout === 'back_to_back' &&
    printableSingleTests.length > 1;

  return (
    <div className="fixed inset-0 z-50 bg-slate-100 flex flex-col w-screen h-screen overflow-hidden">
      <div className="bg-white w-full h-full flex flex-col overflow-hidden relative">
        {/* Top Row: Patient/Visit Title + Primary Actions + Pinned Top-Right Close (X) */}
        <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="min-w-0">
            <div className="font-semibold text-slate-900 text-sm truncate">
              {kind === 'batch'
                ? `Batch Report Print (${batchDetails?.length ?? 1} visits)`
                : `${activeVisit.patientSnapshot.title ? `${activeVisit.patientSnapshot.title} ` : ''}${activeVisit.patientSnapshot.fullName}`}
            </div>
            <div className="text-xs text-slate-500">
              #{activeVisit.patientSnapshot.uid} • {activeVisit.invoiceNo} •{' '}
              {kind === 'report' || kind === 'batch'
                ? letterheadMode === 'designed'
                  ? 'Invoice (Designed)'
                  : activeLetterheadTemplate?.name || 'Lab Letterhead'
                : kind.replace('_', ' ').toUpperCase()}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(kind === 'report' || kind === 'batch') && (
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  qrSyncStatus === 'synced'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : qrSyncStatus === 'syncing'
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
                title="QR report online sync matches current print preview settings"
              >
                {qrSyncStatus === 'syncing' ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : qrSyncStatus === 'offline' ? (
                  <CloudOff className="w-3 h-3" />
                ) : (
                  <QrCode className="w-3 h-3" />
                )}
                {qrSyncStatus === 'syncing'
                  ? 'Syncing QR...'
                  : qrSyncStatus === 'synced'
                    ? 'QR Live ✓'
                    : 'QR Offline'}
              </span>
            )}

            {kind === 'report' && shortShareUrl && (
              <>
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                  title={`Copy short QR link (${shortShareUrl})`}
                >
                  {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span className="hidden md:inline">{linkCopied ? 'Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-700"
                  title="Share short QR report link"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Share</span>
                </button>
              </>
            )}

            <button
              onClick={handlePrint}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>

            <button
              onClick={onClose}
              aria-label="Close Print Preview"
              title="Close"
              className="ml-1 p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Second Toolbar Row: Compact Dropdown + Controls */}
        <div className="px-5 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80">
          <div className="flex flex-wrap items-center gap-2">
            {(kind === 'report' || kind === 'batch') && (
              <>
                <select
                  aria-label="Letterhead Mode"
                  value={
                    letterheadMode === 'designed'
                      ? 'designed'
                      : `lh:${activeLetterheadTemplate?.id ?? ''}`
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'designed') {
                      setLetterheadMode('designed');
                      setShowSignature(activeSettings.showSignatureDefault);
                    } else {
                      const lhId = val.replace(/^lh:/, '');
                      setLetterheadMode('lab');
                      setSelectedLetterheadId(lhId || letterheadTemplates[0]?.id || null);
                      setShowSignature(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {letterheadTemplates.map((lh) => (
                    <option key={lh.id} value={`lh:${lh.id}`}>
                      {lh.name}
                    </option>
                  ))}
                  <option value="designed">Invoice (Designed)</option>
                </select>

                {letterheadMode === 'lab' && activeLetterheadTemplate && (
                  <span
                    className="hidden md:inline-flex items-center px-2 py-1 rounded-md bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-700"
                    title="Reference letterhead image is hidden automatically when printing on pre-printed stationery, and shown on patient QR scans."
                  >
                    Ref BG hidden on print • Visible on QR
                  </span>
                )}

                {letterheadMode === 'designed' && (
                  <button
                    onClick={() => setShowSignature((s) => !s)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                      showSignature ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Signature: {showSignature ? 'ON' : 'OFF'}
                  </button>
                )}

                {!singleTestId && (activeVisit.visitTests.length > 1 || kind === 'batch') && (
                  <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-white">
                    {kind === 'batch' && (
                      <button
                        onClick={() => setPerVisitLayout(true)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${perVisitLayout ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                      >
                        Per Visit
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setPerVisitLayout(false);
                        setLayout('back_to_back');
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${!perVisitLayout && layout === 'back_to_back' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                    >
                      Back-to-back
                    </button>
                    <button
                      onClick={() => {
                        setPerVisitLayout(false);
                        setLayout('separate');
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium ${!perVisitLayout && layout === 'separate' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                    >
                      Separate
                    </button>
                  </div>
                )}

                {hasPending && !singleTestId && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 px-1.5">
                    <input
                      type="checkbox"
                      checked={includePending}
                      onChange={(e) => setIncludePending(e.target.checked)}
                    />
                    Include pending
                  </label>
                )}

                <button
                  onClick={() => setPageSetupOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <Sliders className="w-3.5 h-3.5" /> Page Setup
                </button>
              </>
            )}

            {kind === 'receipt' && (
              <>
                <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-white">
                  {(['a4', 'a5', '80mm', '58mm'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      onClick={() => setReceiptFormat(fmt)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium uppercase ${
                        receiptFormat === fmt ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setPageSetupOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <Sliders className="w-3.5 h-3.5" /> Invoice Setup
                </button>
              </>
            )}
          </div>

          {/* Zoom Controls */}
          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white px-1 py-0.5 gap-1">
            <button
              onClick={() => setZoom((z) => clampZoomPercent(z - 25))}
              className="p-1 text-slate-600 hover:text-slate-900"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <select
              value={zoom}
              onChange={(e) => setZoom(clampZoomPercent(Number(e.target.value)))}
              className="bg-transparent text-xs font-medium text-slate-700 outline-none"
            >
              {ZOOM_LEVELS.map((z) => (
                <option key={z} value={z}>{z}%</option>
              ))}
            </select>
            <button
              onClick={() => setZoom((z) => clampZoomPercent(z + 25))}
              className="p-1 text-slate-600 hover:text-slate-900"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {showPageBreakStrip && (
          <div className="px-5 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Scissors className="w-3.5 h-3.5 text-slate-400" />
              Page Breaks:
            </span>
            {printableSingleTests.slice(1).map((vt) => {
              const active = Boolean(vt.startOnNewPage);
              const isUpdating = updatingPageBreakId === vt.id;
              return (
                <button
                  key={vt.id}
                  type="button"
                  disabled={isUpdating}
                  aria-pressed={active}
                  onClick={() => handleTogglePageBreak(vt)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                  } ${isUpdating ? 'opacity-60 cursor-wait' : ''}`}
                  title={
                    active
                      ? `Starts on a new page before ${vt.nameOnReport || vt.groupName}`
                      : `Click to start a new page before ${vt.nameOnReport || vt.groupName}`
                  }
                >
                  <span>New page before {vt.nameOnReport || vt.groupName}</span>
                </button>
              );
            })}
          </div>
        )}

        {hasUnapproved && showWatermark && (
          <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Unapproved tests carry the <strong>DRAFT / UNAPPROVED</strong> watermark until signed/approved.</span>
          </div>
        )}
        {error && (
          <div className="px-5 py-2 bg-rose-50 text-rose-700 text-xs border-b border-rose-200">{error}</div>
        )}
        {feedback && (
          <div className="px-5 py-2 bg-blue-50 text-blue-700 text-xs border-b border-blue-100">{feedback}</div>
        )}

        {/* Preview Body */}
        <div className="flex-1 bg-slate-700 p-6 overflow-auto flex justify-center items-start">
          <div
            style={{
              width: '840px',
              minHeight: '100%',
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top center',
            }}
          >
            <iframe
              title="Print Preview"
              srcDoc={html}
              className="bg-white shadow-2xl rounded w-full min-h-[1140px] border-0"
            />
          </div>
        </div>

        {/* Full-Screen Page Setup Studio */}
        {pageSetupOpen && (
          <div className="fixed inset-0 z-[60] bg-slate-50 w-screen h-screen flex flex-col overflow-hidden">
            <div className="px-6 py-3 bg-white border-b border-slate-200 flex justify-between items-center shrink-0">
              <span className="font-bold text-sm text-slate-900">
                Page Setup &amp; Letterhead Studio
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPageSetupOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  Back to Preview
                </button>
                <button
                  onClick={() => setPageSetupOpen(false)}
                  aria-label="Close Page Setup"
                  title="Close"
                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <PageSetupPage
                initialTab={kind === 'receipt' || letterheadMode === 'designed' ? 'invoice' : 'print'}
                initialSettings={activeSettings}
                onSaved={(saved) => {
                  setActiveSettings(saved);
                  onSettingsChange?.(saved);
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
