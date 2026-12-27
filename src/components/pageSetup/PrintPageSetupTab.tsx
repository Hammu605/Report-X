import { useState } from 'react';
import { FileText, ImagePlus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import { convertPdfLetterheadToImages } from '../../lib/pdfLetterheadConverter';
import { clampMarginMm } from '../../lib/pageSetupPreview';
import { formatAbnormalDisplay } from '../../shared/calculations';
import type {
  AbnormalColorScheme,
  AbnormalSymbolStyle,
  AbnormalValueStyle,
  LabSettings,
  PageSetupSignatory,
} from '../../shared/types';
import {
  CM_DIMENSION_OPTIONS,
  FONT_SIZE_OPTIONS,
  INVOICE_FONT_OPTIONS,
  LINE_SPACING_OPTIONS,
  PADDING_MM_OPTIONS,
} from './stateHelpers';

interface PrintPageSetupTabProps {
  draft: LabSettings;
  signatories: PageSetupSignatory[];
  previewPaper: 'letterhead' | 'plain';
  setPreviewPaper: (paper: 'letterhead' | 'plain') => void;
  previewMode: 'box' | 'sheet';
  setPreviewMode: (mode: 'box' | 'sheet') => void;
  liveSheetHtml: string;
  updateField: <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => void;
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

  const fontPx = draft.fontSizePx ?? 10;
  const lineSpacing = draft.lineSpacing ?? 0;
  const abStyle = draft.abnormalValueStyle ?? 'bold';
  const abSymbol = draft.abnormalSymbolStyle ?? 'off';
  const abColor = draft.abnormalColorScheme ?? 'red';
  const fullPageUrl = draft.fullPageImageDataUrl ?? '';

  const pageWidthMm = draft.paperSize === 'A5' ? 148 : draft.paperSize === 'Letter' ? 216 : 210;
  const pageHeightMm = draft.paperSize === 'A5' ? 210 : draft.paperSize === 'Letter' ? 279 : 297;

  // Reportify Pro Live Preview shows true 0.0 cm edge start (no artificial minimum height box)
  const topPct = previewPaper === 'letterhead' ? Math.min(45, (headerMm / pageHeightMm) * 100) : 4;
  const bottomPct = previewPaper === 'letterhead' ? Math.min(40, (footerMm / pageHeightMm) * 100) : 5;
  const leftPct = Math.min(20, (sideMm / pageWidthMm) * 100);
  const rightPct = leftPct;

  const activeSignCount = signatories.filter(
    (s) => s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim(),
  ).length;

  const abnormalSample = formatAbnormalDisplay('high', abStyle, abSymbol, abColor);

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
      {/* Reportify Pro Top Tab Header */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Print Page Setup</h2>
            <p className="text-xs text-slate-500">
              {'Configure A4 letterhead image, page dimensions, Signature display, and Typography & abnormal values'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
            Setup status: {fullPageUrl ? 'A4 Letterhead Active' : 'Blank Paper'} • {activeSignCount} Signatory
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Letterhead Image Card (Video 08 clean Choose file bar) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Letterhead Image</h3>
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
              Upload an A4-sized letterhead image (PNG/JPG/WebP/SVG) or single-page PDF (21cm × 29.7cm) for your reports.
            </p>
          </div>

          {/* Page Dimensions Card (Video 08 3-Select Row: Side padding mm, Header height cm, Footer height cm) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Page Dimensions</h3>
              <p className="text-xs text-slate-500">
                Set Header height, Footer height, and Side padding so report content fits cleanly inside your letterhead
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Side padding (mm)</label>
                <select
                  value={PADDING_MM_OPTIONS.includes(sideMm as never) ? sideMm : sideMm}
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

          {/* Signature display Card (Video 08 2x2 Bordered Checkbox Cards) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Signature display</h3>
              <p className="text-xs text-slate-500">
                Choose where to display signatures and doctor names on your reports
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  key: 'signatureOnLetterhead' as const,
                  checked: draft.signatureOnLetterhead ?? true,
                  label: 'Signature on Letterhead',
                  hint: 'Show signature graphic on letterhead prints',
                },
                {
                  key: 'doctorNameOnLetterhead' as const,
                  checked: draft.doctorNameOnLetterhead ?? true,
                  label: 'Doctor Name on Letterhead',
                  hint: 'Show title & designation on letterhead prints',
                },
                {
                  key: 'signatureOnPlain' as const,
                  checked: draft.signatureOnPlain ?? false,
                  label: 'Signature on Plain Print',
                  hint: 'Show signature graphic when letterhead is OFF',
                },
                {
                  key: 'doctorNameOnPlain' as const,
                  checked: draft.doctorNameOnPlain ?? false,
                  label: 'Doctor Name on Plain Print',
                  hint: 'Show title & designation when letterhead is OFF',
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    item.checked
                      ? 'border-blue-300 bg-blue-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => updateField(item.key, e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-800">{item.label}</div>
                    <div className="text-[11px] text-slate-500">{item.hint}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Expandable Advanced Typography, Blank Paper Margins & Report Options */}
          <details className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <summary className="text-sm font-bold text-slate-900 cursor-pointer select-none">
              {'Typography & abnormal values, Blank Margins & Report Defaults'}
            </summary>
            <div className="pt-4 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Report Font</label>
                  <select
                    value={draft.fontFamily || 'Arial'}
                    onChange={(e) => updateField('fontFamily', e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    {INVOICE_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Font size (px)</label>
                  <select
                    value={fontPx}
                    onChange={(e) => updateField('fontSizePx', Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value={0}>Default (pt)</option>
                    {FONT_SIZE_OPTIONS.map((sz) => (
                      <option key={sz} value={sz}>{sz}px</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Line spacing</label>
                  <select
                    value={lineSpacing}
                    onChange={(e) => updateField('lineSpacing', Number(e.target.value))}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    {LINE_SPACING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Default Layout</label>
                  <select
                    value={draft.printLayoutDefault ?? 'separate'}
                    onChange={(e) =>
                      updateField('printLayoutDefault', e.target.value as LabSettings['printLayoutDefault'])
                    }
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="separate">Separate Pages</option>
                    <option value="back_to_back">Back-to-back</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Abnormal emphasis</label>
                  <select
                    value={abStyle}
                    onChange={(e) => updateField('abnormalValueStyle', e.target.value as AbnormalValueStyle)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="bold">Bold</option>
                    <option value="bold-underline">Bold &amp; Underline</option>
                    <option value="underline">Underline</option>
                    <option value="none">Normal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">High/Low indicator</label>
                  <select
                    value={abSymbol}
                    onChange={(e) => updateField('abnormalSymbolStyle', e.target.value as AbnormalSymbolStyle)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="off">Off</option>
                    <option value="arrows">Arrows (↑ / ↓)</option>
                    <option value="letters">Letters (H / L)</option>
                    <option value="triangles">Triangles (▲ / ▼)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Abnormal color</label>
                  <select
                    value={abColor}
                    onChange={(e) => updateField('abnormalColorScheme', e.target.value as AbnormalColorScheme)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="red">Red</option>
                    <option value="red-blue">Red (High) / Blue (Low)</option>
                    <option value="red-green">Red / Green</option>
                    <option value="off">Black only</option>
                  </select>
                </div>
              </div>

              <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                <span className="text-slate-500">Abnormal Sample Render:</span>
                <span
                  style={{
                    color: abnormalSample.color,
                    fontWeight: abnormalSample.fontWeight,
                    textDecoration: abnormalSample.textDecoration,
                  }}
                >
                  18.5 {abnormalSample.symbol}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Blank Paper Top (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={20}
                    value={draft.marginTopMm ?? 8}
                    onChange={(e) =>
                      updateField('marginTopMm', Math.min(20, Math.max(4, clampMarginMm(Number(e.target.value)))))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Blank Paper Bottom (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={24}
                    value={draft.marginBottomMm ?? 10}
                    onChange={(e) =>
                      updateField('marginBottomMm', Math.min(24, Math.max(4, clampMarginMm(Number(e.target.value)))))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.showDepartmentHeader ?? true}
                      onChange={(e) => updateField('showDepartmentHeader', e.target.checked)}
                    />
                    Department Headings
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.showBarcode ?? true}
                      onChange={(e) => updateField('showBarcode', e.target.checked)}
                    />
                    Patient Barcode
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={draft.showTestMethod ?? true}
                      onChange={(e) => updateField('showTestMethod', e.target.checked)}
                    />
                    Test Method
                  </label>
                </div>
              </div>
            </div>
          </details>
        </div>

        {/* Right Live Preview (Video 08: 100% sharp letterhead + solid gray Content box) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 shadow-sm sticky top-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Preview</h3>
              <p className="text-[11px] text-slate-500">Header {headerCm.toFixed(1)}cm • Footer {footerCm.toFixed(1)}cm</p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('box')}
                  className={`px-2 py-1 rounded ${previewMode === 'box' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Zones
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('sheet')}
                  className={`px-2 py-1 rounded ${previewMode === 'sheet' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Full Report
                </button>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewPaper('letterhead')}
                  className={`px-2 py-1 rounded ${previewPaper === 'letterhead' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Letterhead
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper('plain')}
                  className={`px-2 py-1 rounded ${previewPaper === 'plain' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Plain
                </button>
              </div>
            </div>
          </div>

          {previewMode === 'box' ? (
            <div
              className="relative w-full mx-auto bg-white border border-slate-300 shadow-inner rounded-lg overflow-hidden"
              style={{ aspectRatio: `${pageWidthMm} / ${pageHeightMm}`, maxWidth: '370px' }}
            >
              {previewPaper === 'letterhead' && fullPageUrl && (
                <img
                  src={fullPageUrl}
                  alt="Letterhead template"
                  className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                />
              )}

              {previewPaper === 'letterhead' && topPct > 0 && (
                <div
                  className="absolute top-0 left-0 right-0 flex items-center justify-center border-b border-dashed border-rose-400/80 pointer-events-none"
                  style={{ height: `${topPct}%` }}
                >
                  <span className="px-2 py-0.5 rounded bg-white/85 text-[10px] font-bold text-rose-600 shadow-sm">
                    Header ({headerCm.toFixed(1)} cm)
                  </span>
                </div>
              )}

              <div
                className="absolute bg-slate-200/95 border border-slate-400/90 flex flex-col items-center justify-center text-center px-3 shadow-sm"
                style={{
                  top: `${topPct}%`,
                  bottom: `${bottomPct}%`,
                  left: `${leftPct}%`,
                  right: `${rightPct}%`,
                }}
              >
                <span className="text-xs font-bold text-slate-700">Content</span>
                <span className="text-[10px] text-slate-500 mt-0.5">
                  Side {sideMm}mm • {draft.paperSize || 'A4'}
                </span>
              </div>

              {previewPaper === 'letterhead' && bottomPct > 0 && (
                <div
                  className="absolute bottom-0 left-0 right-0 flex items-center justify-center border-t border-dashed border-rose-400/80 pointer-events-none"
                  style={{ height: `${bottomPct}%` }}
                >
                  <span className="px-2 py-0.5 rounded bg-white/85 text-[10px] font-bold text-rose-600 shadow-sm">
                    Footer ({footerCm.toFixed(1)} cm)
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-100 h-[470px]">
              <iframe
                title="Page Setup Live Preview"
                srcDoc={liveSheetHtml}
                className="w-full h-full border-0 bg-white"
              />
            </div>
          )}

          <p className="text-[11px] text-slate-500 text-center">
            Preview shows how your page will appear when printed. Adjust dimensions to fit your letterhead design.
          </p>
        </div>
      </div>
    </div>
  );
}
