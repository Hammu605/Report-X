import { useEffect, useState } from 'react';
import { FileText, ImagePlus, Info, RefreshCw, Save, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import { convertPdfLetterheadToImages } from '../../lib/pdfLetterheadConverter';
import type { LabSettings, PageSetupSignatory } from '../../shared/types';
import ScaledA4Frame from './ScaledA4Frame';
import { CM_DIMENSION_OPTIONS, PADDING_MM_OPTIONS } from './stateHelpers';

export type PreviewPaperMode = 'letterhead' | 'plain' | 'invoice';

interface NumericMmInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  ariaLabel?: string;
}

/**
 * String-buffered numeric input so users can freely backspace, clear, and type
 * multi-digit values (e.g. 12, 18, 20) without the value snapping mid-keystroke.
 */
function NumericMmInput({ label, value, min, max, onCommit, ariaLabel }: NumericMmInputProps) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setText(String(value));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
    setText(String(clamped));
    onCommit(clamped);
  };

  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel || label}
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, '');
          setText(digits);
          const n = Number(digits);
          if (digits !== '' && Number.isFinite(n) && n >= min && n <= max) {
            onCommit(Math.round(n));
          }
        }}
        onBlur={() => {
          setFocused(false);
          commitValue(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />
      <div className="text-[10px] text-slate-400 mt-0.5">{min}–{max} mm</div>
    </div>
  );
}

interface PrintPageSetupTabProps {
  draft: LabSettings;
  signatories: PageSetupSignatory[];
  previewPaper: PreviewPaperMode;
  setPreviewPaper: (paper: PreviewPaperMode) => void;
  previewMode: 'box' | 'sheet';
  setPreviewMode: (mode: 'box' | 'sheet') => void;
  liveSheetHtml: string;
  updateField: <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => void;
  onSwitchToInvoiceTab?: () => void;
  onError: (msg: string | null) => void;
  onSave?: () => Promise<void> | void;
  onPersistPatch?: (patch: Partial<LabSettings>, toastMsg: string) => Promise<void>;
  saving?: boolean;
}

export default function PrintPageSetupTab({
  draft,
  signatories,
  previewPaper,
  setPreviewPaper,
  previewMode,
  setPreviewMode,
  liveSheetHtml,
  updateField,
  onSwitchToInvoiceTab,
  onError,
  onSave,
  onPersistPatch,
  saving = false,
}: PrintPageSetupTabProps) {
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadedFileLabel, setUploadedFileLabel] = useState<string>('');
  const headerMm = Math.max(0, Number(draft.headerHeightMm ?? 10));
  const footerMm = Math.max(0, Number(draft.footerHeightMm ?? 10));
  const sideMm = Math.max(0, Number(draft.sidePaddingMm ?? 5));
  const headerCm = Number((headerMm / 10).toFixed(1));
  const footerCm = Number((footerMm / 10).toFixed(1));
  const fullPageUrl = draft.fullPageImageDataUrl ?? '';

  const pageWidthMm = draft.paperSize === 'A5' ? 148 : draft.paperSize === 'Letter' ? 216 : 210;
  const pageHeightMm = draft.paperSize === 'A5' ? 210 : draft.paperSize === 'Letter' ? 279 : 297;

  const topPct =
    previewPaper === 'letterhead'
      ? Math.min(45, (headerMm / pageHeightMm) * 100)
      : Math.min(20, ((draft.marginTopMm ?? 8) / pageHeightMm) * 100);
  const bottomPct =
    previewPaper === 'letterhead'
      ? Math.min(40, (footerMm / pageHeightMm) * 100)
      : Math.min(20, ((draft.marginBottomMm ?? 10) / pageHeightMm) * 100);
  const leftPct = Math.min(20, (sideMm / pageWidthMm) * 100);
  const rightPct = leftPct;

  const activeSignCount = signatories.filter(
    (s) => s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim(),
  ).length;

  const handleUploadLetterhead = async () => {
    onError(null);
    const picked = await labApi.pickLetterheadFiles();
    if (!picked || picked.length === 0) return;
    const first = picked[0];
    setUploadingFile(true);
    try {
      let dataUrl = first.dataUrl;
      let label = first.name;
      if (first.mimeType === 'application/pdf' || /\.pdf$/i.test(first.name)) {
        const pages = await convertPdfLetterheadToImages(first, 1);
        if (pages.length === 0 || !pages[0].dataUrl) {
          throw new Error('Could not extract page 1 from the selected PDF file.');
        }
        dataUrl = pages[0].dataUrl;
        label = `${first.name} (Page 1)`;
      }
      if (!dataUrl) return;
      setUploadedFileLabel(label);
      if (onPersistPatch) {
        await onPersistPatch({ fullPageImageDataUrl: dataUrl }, 'Letterhead uploaded & saved.');
      } else {
        updateField('fullPageImageDataUrl', dataUrl);
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load letterhead file');
    } finally {
      setUploadingFile(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Tab Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Print Page Setup</h2>
            <p className="text-xs text-slate-500">
              Upload your pre-printed A4 letterhead image/PDF and align Header, Footer &amp; Blank Margins. Signatures remain OFF on pre-printed &amp; blank sheets.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
            Setup status: {fullPageUrl ? 'A4 Letterhead Active' : 'Blank Paper'} • {activeSignCount} Signatory (for Invoice A4)
          </span>
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Page Setup
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Compact Controls Left (5 cols) + Large Crisp Scaled A4 Preview Right (7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Uploaded Full-Page Letterhead Image/PDF */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Lab Letterhead Image / PDF</h3>
            <div className="flex items-center justify-between gap-2 px-3 py-2 border border-slate-200 rounded-lg bg-slate-50/70">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  disabled={uploadingFile}
                  onClick={handleUploadLetterhead}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 shrink-0"
                >
                  {uploadingFile ? (
                    <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                  )}
                  {uploadingFile ? 'Converting...' : 'Choose file'}
                </button>
                <span className="text-xs text-slate-600 truncate">
                  {fullPageUrl
                    ? uploadedFileLabel || 'A4_Letterhead_Image (uploaded)'
                    : 'No letterhead image or PDF uploaded'}
                </span>
              </div>
              {fullPageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFileLabel('');
                    if (onPersistPatch) {
                      void onPersistPatch({ fullPageImageDataUrl: '' }, 'Letterhead removed.');
                    } else {
                      updateField('fullPageImageDataUrl', '');
                    }
                  }}
                  className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50"
                  title="Remove letterhead image"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Pre-printed A4 letterhead image (PNG/JPG/WebP/SVG) or single-page PDF (21cm × 29.7cm). Signatures stay hidden automatically in Lab Letterhead mode.
            </p>
          </div>

          {/* 2. Page Dimensions */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Letterhead Page Dimensions</h3>
              <p className="text-xs text-slate-500">
                Set Header height, Footer height, and Side padding so report text stays neatly inside your pre-printed margins.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Side padding (mm)</label>
                <select
                  value={sideMm}
                  onChange={(e) => updateField('sidePaddingMm', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  {!PADDING_MM_OPTIONS.includes(sideMm as never) && (
                    <option value={sideMm}>{sideMm} mm (custom)</option>
                  )}
                  {PADDING_MM_OPTIONS.map((mm) => (
                    <option key={mm} value={mm}>
                      {mm} mm
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Header height (cm)</label>
                <select
                  value={headerCm}
                  onChange={(e) => updateField('headerHeightMm', Math.round(Number(e.target.value) * 10))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  {!CM_DIMENSION_OPTIONS.includes(headerCm) && (
                    <option value={headerCm}>{headerCm.toFixed(1)} cm</option>
                  )}
                  {CM_DIMENSION_OPTIONS.map((cm) => (
                    <option key={cm} value={cm}>
                      {cm.toFixed(1)} cm
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Footer height (cm)</label>
                <select
                  value={footerCm}
                  onChange={(e) => updateField('footerHeightMm', Math.round(Number(e.target.value) * 10))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  {!CM_DIMENSION_OPTIONS.includes(footerCm) && (
                    <option value={footerCm}>{footerCm.toFixed(1)} cm</option>
                  )}
                  {CM_DIMENSION_OPTIONS.map((cm) => (
                    <option key={cm} value={cm}>
                      {cm.toFixed(1)} cm
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 3. Blank Paper Margins (Editable buffered inputs — No Letterhead / physical stationery) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Blank Paper Margins (No Letterhead)</h3>
              <p className="text-xs text-slate-500">
                Top and bottom margins when printing in No Letterhead or Designed A4 mode. Type any number directly.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumericMmInput
                label="Blank Paper Top (mm)"
                value={draft.marginTopMm ?? 8}
                min={4}
                max={20}
                onCommit={(v) => updateField('marginTopMm', v)}
              />
              <NumericMmInput
                label="Blank Paper Bottom (mm)"
                value={draft.marginBottomMm ?? 10}
                min={4}
                max={24}
                onCommit={(v) => updateField('marginBottomMm', v)}
              />
            </div>
          </div>

          {/* Clean link to Invoice / Designed A4 Tab */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3.5 flex items-start gap-2.5 text-xs text-blue-900">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="leading-relaxed">
                <strong>Signature display, Typography, Abnormal Values, Custom Header &amp; Bottom Lines</strong> are now cleanly organized under the <strong>Invoice</strong> tab (used for your 3rd Designed A4 report print mode).
              </p>
              {onSwitchToInvoiceTab && (
                <button
                  type="button"
                  onClick={onSwitchToInvoiceTab}
                  className="font-bold text-blue-700 hover:underline"
                >
                  Open Invoice &amp; Designed A4 Settings &rarr;
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Large Scaled Live Preview (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm sticky top-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Preview</h3>
              <p className="text-[11px] text-slate-500">
                {previewPaper === 'letterhead'
                  ? `Lab Letterhead • Header ${headerCm.toFixed(1)}cm • Footer ${footerCm.toFixed(1)}cm • Side ${sideMm}mm`
                  : previewPaper === 'invoice'
                    ? 'Invoice (Designed A4) • Custom header, signatures & bottom lines'
                    : `No Letterhead (Blank) • Top ${draft.marginTopMm ?? 8}mm • Bottom ${draft.marginBottomMm ?? 10}mm`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('box')}
                  className={`px-2.5 py-1 rounded ${previewMode === 'box' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Zones
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('sheet')}
                  className={`px-2.5 py-1 rounded ${previewMode === 'sheet' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Full Report
                </button>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewPaper('letterhead')}
                  className={`px-2.5 py-1 rounded ${previewPaper === 'letterhead' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Letterhead
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper('plain')}
                  className={`px-2.5 py-1 rounded ${previewPaper === 'plain' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Plain
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper('invoice')}
                  className={`px-2.5 py-1 rounded ${previewPaper === 'invoice' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Invoice
                </button>
              </div>
            </div>
          </div>

          {previewMode === 'box' ? (
            <div className="w-full rounded-xl border border-slate-300 bg-slate-200/70 p-4 flex justify-center">
              <div
                className="relative w-full bg-white border border-slate-300 shadow-lg rounded-sm overflow-hidden"
                style={{ aspectRatio: `${pageWidthMm} / ${pageHeightMm}`, maxWidth: '500px' }}
              >
                {previewPaper === 'letterhead' && fullPageUrl && (
                  <img
                    src={fullPageUrl}
                    alt="Letterhead template"
                    className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                  />
                )}

                {previewPaper !== 'plain' && topPct > 0 && (
                  <div
                    className="absolute top-0 left-0 right-0 flex items-center justify-center border-b border-dashed border-rose-400/80 pointer-events-none bg-rose-50/30"
                    style={{ height: `${topPct}%` }}
                  >
                    <span className="px-2 py-0.5 rounded bg-white/90 text-[10px] font-bold text-rose-600 shadow-sm">
                      {previewPaper === 'letterhead' ? `Header (${headerCm.toFixed(1)} cm)` : 'Designed Header'}
                    </span>
                  </div>
                )}

                <div
                  className="absolute bg-slate-200/90 border border-slate-400/90 flex flex-col items-center justify-center text-center px-3 shadow-sm"
                  style={{
                    top: `${topPct}%`,
                    bottom: `${bottomPct}%`,
                    left: `${leftPct}%`,
                    right: `${rightPct}%`,
                  }}
                >
                  <span className="text-sm font-bold text-slate-700">Content Area</span>
                  <span className="text-[11px] text-slate-500 mt-0.5">
                    Side {sideMm}mm • {draft.paperSize || 'A4'} ({pageWidthMm}×{pageHeightMm}mm)
                  </span>
                </div>

                {previewPaper !== 'plain' && bottomPct > 0 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 flex items-center justify-center border-t border-dashed border-rose-400/80 pointer-events-none bg-rose-50/30"
                    style={{ height: `${bottomPct}%` }}
                  >
                    <span className="px-2 py-0.5 rounded bg-white/90 text-[10px] font-bold text-rose-600 shadow-sm">
                      {previewPaper === 'letterhead' ? `Footer (${footerCm.toFixed(1)} cm)` : 'Designed Footer'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <ScaledA4Frame
              html={liveSheetHtml}
              pageWidthMm={pageWidthMm}
              pageHeightMm={pageHeightMm}
              title="Page Setup Live Preview"
            />
          )}

          <p className="text-[11px] text-slate-500 text-center">
            True {draft.paperSize || 'A4'} scaled sheet preview — switch between Zones and Full Report to verify exact print placement.
          </p>
        </div>
      </div>
    </div>
  );
}
