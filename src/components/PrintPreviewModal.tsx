import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, Printer, Scissors, Sliders, X, ZoomIn, ZoomOut } from 'lucide-react';
import PageSetupPage from '../pages/PageSetupPage';
import { labApi } from '../lib/api';
import { ZOOM_LEVELS, clampZoomPercent } from '../lib/pageSetupPreview';
import { sanitizeFilename } from '../shared/calculations';
import {
  buildBatchReportPrintHtml,
  buildCollectionSlipHtml,
  buildReceiptPrintHtml,
  buildReportPrintHtml,
  buildSampleStickerHtml,
  resolvePrintableTests,
} from '../shared/printTemplates';
import type {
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
  const [letterheadMode, setLetterheadMode] = useState<ReportLetterheadMode>(
    settings.letterheadDefault ? 'lab' : 'plain',
  );
  const letterhead = letterheadMode !== 'plain';
  const [showSignature, setShowSignature] = useState(settings.showSignatureDefault);
  const [showWatermark, setShowWatermark] = useState(isMasterWatermarkEnabled(settings));
  const [layout, setLayout] = useState<PrintLayoutMode>(detail.printMode ?? 'separate');
  const [perVisitLayout, setPerVisitLayout] = useState(kind === 'batch');
  const [includePending, setIncludePending] = useState(false);
  const [receiptFormat, setReceiptFormat] = useState<ReceiptFormat>(settings.receiptFormatDefault);
  const [zoom, setZoom] = useState(100);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [updatingPageBreakId, setUpdatingPageBreakId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const partnerLetterheadImages = useMemo(() => {
    try {
      const parsed = JSON.parse(visitReferer?.letterheadFilesJson ?? '[]') as Array<{
        id?: string;
        name?: string;
        mimeType?: string;
        dataUrl?: string;
      }>;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (f) => f && typeof f.dataUrl === 'string' && f.dataUrl.startsWith('data:image/'),
      ) as Array<{ id: string; name: string; dataUrl: string }>;
    } catch {
      return [];
    }
  }, [visitReferer?.letterheadFilesJson]);
  const [selectedPartnerLhUrl, setSelectedPartnerLhUrl] = useState<string>(
    visitReferer?.letterheadDataUrl || '',
  );

  useEffect(() => {
    setActiveVisit(detail);
  }, [detail]);

  useEffect(() => {
    setSelectedPartnerLhUrl(visitReferer?.letterheadDataUrl || partnerLetterheadImages[0]?.dataUrl || '');
  }, [visitReferer?.id, visitReferer?.letterheadDataUrl, partnerLetterheadImages]);

  useEffect(() => {
    setLayout(detail.printMode ?? 'separate');
  }, [detail.id]);

  useEffect(() => {
    setActiveSettings(settings);
    setLetterheadMode(settings.letterheadDefault ? 'lab' : 'plain');
    setShowSignature(settings.letterheadDefault ? settings.showSignatureDefault : false);
    setShowWatermark(isMasterWatermarkEnabled(settings));
    setReceiptFormat(settings.receiptFormatDefault);
  }, [settings]);

  const effectivePartnerLhUrl =
    selectedPartnerLhUrl || visitReferer?.letterheadDataUrl || partnerLetterheadImages[0]?.dataUrl || '';

  const partnerPrintExtras = useMemo(
    () => ({
      letterheadMode,
      customLetterheadDataUrl: effectivePartnerLhUrl,
      customHeaderHeightMm: Math.round((visitReferer?.letterheadHeaderCm ?? 3.5) * 10),
      customFooterHeightMm: Math.round((visitReferer?.letterheadFooterCm ?? 2.0) * 10),
      hideRefererName: visitReferer?.showNameInReport === false,
      showDepartmentHeader: activeSettings.showDepartmentHeader ?? true,
    }),
    [letterheadMode, effectivePartnerLhUrl, visitReferer, activeSettings.showDepartmentHeader],
  );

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
        letterhead,
        showSignature,
        showWatermark,
        layout,
        perVisitLayout,
        includePending,
        ...partnerPrintExtras,
      });
    }
    return buildReportPrintHtml(activeVisit, activeSettings, {
      letterhead,
      showSignature,
      showWatermark,
      layout,
      includePending,
      singleTestId,
      ...partnerPrintExtras,
    });
  }, [kind, activeVisit, batchDetails, activeSettings, receiptFormat, stickerTests, letterhead, showSignature, showWatermark, layout, perVisitLayout, includePending, singleTestId, partnerPrintExtras]);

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
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-6xl h-[92vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden relative">
        {/* Top Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div>
            <div className="font-semibold text-slate-900 text-sm">
              {kind === 'batch'
                ? `Batch Report Print (${batchDetails?.length ?? 1} visits)`
                : `${activeVisit.patientSnapshot.title ? `${activeVisit.patientSnapshot.title} ` : ''}${activeVisit.patientSnapshot.fullName}`}
            </div>
            <div className="text-xs text-slate-500">
              #{activeVisit.patientSnapshot.uid} • {activeVisit.invoiceNo} •{' '}
              {kind === 'report' || kind === 'batch'
                ? letterhead
                  ? 'With Letterhead'
                  : 'Without Letterhead'
                : kind.replace('_', ' ').toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(kind === 'report' || kind === 'batch') && (
              <>
                {visitReferer?.letterheadEnabled ? (
                  <>
                    <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                      {(
                        [
                          ['plain', 'No Letterhead'],
                          ['lab', 'Lab Letterhead'],
                          ['partner', 'Partner Letterhead'],
                          ['partner_blank', 'Partner Blank Margin'],
                        ] as Array<[ReportLetterheadMode, string]>
                      ).map(([m, label]) => (
                        <button
                          key={m}
                          onClick={() => {
                            setLetterheadMode(m);
                            setShowSignature(m === 'plain' ? false : activeSettings.showSignatureDefault);
                          }}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${
                            letterheadMode === m ? 'bg-blue-600 text-white' : 'text-slate-600'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {letterheadMode === 'partner' && partnerLetterheadImages.length > 1 && (
                      <select
                        value={effectivePartnerLhUrl}
                        onChange={(e) => setSelectedPartnerLhUrl(e.target.value)}
                        title="Choose partner letterhead template"
                        className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
                      >
                        {partnerLetterheadImages.map((img, idx) => (
                          <option key={img.id} value={img.dataUrl}>
                            {img.name || `Template ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                ) : (
                  <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                    <button
                      onClick={() => {
                        setLetterheadMode('plain');
                        setShowSignature(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${!letterhead ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                    >
                      Without Letterhead
                    </button>
                    <button
                      onClick={() => {
                        setLetterheadMode('lab');
                        setShowSignature(activeSettings.showSignatureDefault);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${letterhead ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                    >
                      With Letterhead
                    </button>
                  </div>
                )}

                <button
                  onClick={() => setShowSignature((s) => !s)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                    showSignature ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  Signature: {showSignature ? 'ON' : 'OFF'}
                </button>

                {isMasterWatermarkEnabled(activeSettings) && (
                  <button
                    onClick={() => setShowWatermark((w) => !w)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                      showWatermark ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                    title="Toggle custom watermark on/off for this print"
                  >
                    Watermark: {showWatermark ? 'ON' : 'OFF'}
                  </button>
                )}

                {!singleTestId && (activeVisit.visitTests.length > 1 || kind === 'batch') && (
                  <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                    {kind === 'batch' && (
                      <button
                        onClick={() => setPerVisitLayout(true)}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${perVisitLayout ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                      >
                        Per Visit
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setPerVisitLayout(false);
                        setLayout('back_to_back');
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${!perVisitLayout && layout === 'back_to_back' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                    >
                      Back-to-back
                    </button>
                    <button
                      onClick={() => {
                        setPerVisitLayout(false);
                        setLayout('separate');
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${!perVisitLayout && layout === 'separate' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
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
              <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                {(['a4', 'a5', '80mm', '58mm'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setReceiptFormat(fmt)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium uppercase ${
                      receiptFormat === fmt ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            )}

            {/* Zoom */}
            <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 px-1 py-0.5 gap-1">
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

            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
              <X className="w-5 h-5" />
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
              className="bg-white shadow-2xl rounded w-full min-h-[1060px] border-0"
            />
          </div>
        </div>

        {/* Inline Page Setup Modal Drawer */}
        {pageSetupOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-slate-50 w-full max-w-6xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
              <div className="px-5 py-3 bg-white border-b border-slate-200 flex justify-between items-center">
                <span className="font-bold text-sm text-slate-900">Quick Page Setup & Letterhead Studio</span>
                <button
                  onClick={() => setPageSetupOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                <PageSetupPage
                  embedded
                  initialSettings={activeSettings}
                  onSaved={(saved) => {
                    setActiveSettings(saved);
                    setShowWatermark(isMasterWatermarkEnabled(saved));
                    onSettingsChange?.(saved);
                    setPageSetupOpen(false);
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
