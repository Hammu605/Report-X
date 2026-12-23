import { ImagePlus, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import { clampMarginMm } from '../../lib/pageSetupPreview';
import { formatAbnormalDisplay } from '../../shared/calculations';
import type {
  AbnormalColorScheme,
  AbnormalSymbolStyle,
  AbnormalValueStyle,
  LabSettings,
  PageSetupSignatory,
} from '../../shared/types';
import { FONT_SIZE_OPTIONS, LINE_SPACING_OPTIONS } from './stateHelpers';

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
}: PrintPageSetupTabProps) {
  const headerMm = draft.headerHeightMm ?? 10;
  const footerMm = draft.footerHeightMm ?? 10;
  const sideMm = draft.sidePaddingMm ?? 5;
  const fontPx = draft.fontSizePx ?? 10;
  const lineSpacing = draft.lineSpacing ?? 0;
  const abStyle = draft.abnormalValueStyle ?? 'bold';
  const abSymbol = draft.abnormalSymbolStyle ?? 'letters';
  const abColor = draft.abnormalColorScheme ?? 'red-blue';
  const sampleHigh = formatAbnormalDisplay('high', abStyle, abSymbol, abColor);
  const sampleLow = formatAbnormalDisplay('low', abStyle, abSymbol, abColor);

  const a4TotalMm = 297;
  const topPct = Math.min(40, (headerMm / a4TotalMm) * 100);
  const botPct = Math.min(35, (footerMm / a4TotalMm) * 100);
  const sidePct = Math.min(25, (sideMm / 210) * 100);

  const handleUploadLetterhead = async () => {
    try {
      const url = await labApi.pickImageDataUrl();
      if (url) {
        updateField('fullPageImageDataUrl', url);
        updateField('letterheadDefault', true);
        setPreviewPaper('letterhead');
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to pick letterhead image');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-4">
        {/* Letterhead image */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Letterhead image</h2>
              <p className="text-[11px] text-slate-500">
                Upload a full-page A4 letterhead image (21cm × 29.7cm). Report content is placed inside Header/Footer/Side margins over this page.
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                draft.fullPageImageDataUrl
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {draft.fullPageImageDataUrl ? 'Uploaded' : 'Not uploaded'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUploadLetterhead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
            >
              <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
              {draft.fullPageImageDataUrl ? 'Replace A4 Letterhead Image' : 'Upload A4 Letterhead Image'}
            </button>
            {draft.fullPageImageDataUrl && (
              <button
                type="button"
                onClick={() => updateField('fullPageImageDataUrl', '')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.letterheadDefault}
                onChange={(e) => {
                  updateField('letterheadDefault', e.target.checked);
                  setPreviewPaper(e.target.checked ? 'letterhead' : 'plain');
                }}
              />
              Default print with letterhead ON
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.showDraftWatermark !== false}
                onChange={(e) => updateField('showDraftWatermark', e.target.checked)}
              />
              Show DRAFT watermark on unapproved tests
            </label>
          </div>
        </section>

        {/* Page margins */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Page margins</h2>
            <p className="text-[11px] text-slate-500">
              Adjust top, bottom, and side spacing (in mm). Applied immediately in both Live Preview and PDF/Print.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Header height (Pre-printed Gap mm)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={headerMm}
                onChange={(e) => updateField('headerHeightMm', clampMarginMm(Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Footer height (Pre-printed Gap mm)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={footerMm}
                onChange={(e) => updateField('footerHeightMm', clampMarginMm(Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Side padding (mm)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={sideMm}
                onChange={(e) => updateField('sidePaddingMm', clampMarginMm(Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Blank Paper Top Margin (mm)</label>
              <input
                type="number"
                min={4}
                max={20}
                value={Math.min(20, Math.max(4, Number(draft.marginTopMm ?? 8)))}
                onChange={(e) => updateField('marginTopMm', Math.min(20, Math.max(4, Number(e.target.value) || 8)))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Blank Paper Bottom Margin (mm)</label>
              <input
                type="number"
                min={4}
                max={24}
                value={Math.min(24, Math.max(4, Number(draft.marginBottomMm ?? 10)))}
                onChange={(e) => updateField('marginBottomMm', Math.min(24, Math.max(4, Number(e.target.value) || 10)))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>
        </section>

        {/* Signature display matrix */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Signature display</h2>
            <p className="text-[11px] text-slate-500">
              Choose whether signature image and doctor name &amp; title print on Letterhead vs Plain paper.
            </p>
          </div>

          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="text-left py-1.5 font-semibold">Element</th>
                <th className="text-center py-1.5 font-semibold">Letterhead</th>
                <th className="text-center py-1.5 font-semibold">Plain</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="py-2 font-medium text-slate-700">Signature image</td>
                <td className="py-2 text-center">
                  <input
                    type="checkbox"
                    checked={draft.signatureOnLetterhead !== false}
                    onChange={(e) => updateField('signatureOnLetterhead', e.target.checked)}
                  />
                </td>
                <td className="py-2 text-center">
                  <input
                    type="checkbox"
                    checked={draft.signatureOnPlain !== false}
                    onChange={(e) => updateField('signatureOnPlain', e.target.checked)}
                  />
                </td>
              </tr>
              <tr>
                <td className="py-2 font-medium text-slate-700">Doctor name &amp; title</td>
                <td className="py-2 text-center">
                  <input
                    type="checkbox"
                    checked={draft.doctorNameOnLetterhead !== false}
                    onChange={(e) => updateField('doctorNameOnLetterhead', e.target.checked)}
                  />
                </td>
                <td className="py-2 text-center">
                  <input
                    type="checkbox"
                    checked={draft.doctorNameOnPlain !== false}
                    onChange={(e) => updateField('doctorNameOnPlain', e.target.checked)}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Typography & abnormal values */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Typography &amp; abnormal values</h2>

          <div>
            <div className="text-[11px] font-semibold text-slate-600 mb-1.5">Font size</div>
            <div className="flex flex-wrap gap-1.5">
              {FONT_SIZE_OPTIONS.map((px) => (
                <button
                  key={px}
                  type="button"
                  onClick={() => updateField('fontSizePx', px)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    fontPx === px
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {px} px
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Line spacing</label>
              <select
                value={lineSpacing}
                onChange={(e) => updateField('lineSpacing', Number(e.target.value))}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                {LINE_SPACING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal value style</label>
              <select
                value={abStyle}
                onChange={(e) => updateField('abnormalValueStyle', e.target.value as AbnormalValueStyle)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="none">None (Normal)</option>
                <option value="bold">Bold</option>
                <option value="underline">Underline</option>
                <option value="bold-underline">Bold + Underline</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal symbol</label>
              <select
                value={abSymbol}
                onChange={(e) => updateField('abnormalSymbolStyle', e.target.value as AbnormalSymbolStyle)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="off">Off</option>
                <option value="arrows">Arrows (↑ / ↓)</option>
                <option value="letters">Letters ([H] / [L])</option>
                <option value="triangles">Triangles (▲ / ▼)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal value colour</label>
              <select
                value={abColor}
                onChange={(e) => updateField('abnormalColorScheme', e.target.value as AbnormalColorScheme)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="red-blue">Red (High) / Blue (Low)</option>
                <option value="red">Red only</option>
                <option value="red-green">Red (High) / Green (Low)</option>
                <option value="off">Black only</option>
              </select>
            </div>
          </div>
        </section>
      </div>

      {/* Right Column: Live preview + Setup status */}
      <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800">Live preview</span>
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewPaper('letterhead')}
                  className={`px-2 py-0.5 rounded font-medium ${
                    previewPaper === 'letterhead' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Letterhead
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper('plain')}
                  className={`px-2 py-0.5 rounded font-medium ${
                    previewPaper === 'plain' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Plain
                </button>
              </div>
              <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('box')}
                  className={`px-2 py-0.5 rounded font-medium ${
                    previewMode === 'box' ? 'bg-slate-800 text-white' : 'text-slate-600'
                  }`}
                >
                  Zones
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('sheet')}
                  className={`px-2 py-0.5 rounded font-medium ${
                    previewMode === 'sheet' ? 'bg-slate-800 text-white' : 'text-slate-600'
                  }`}
                >
                  Full Sheet
                </button>
              </div>
            </div>
          </div>

          {previewMode === 'box' ? (
            <div className="p-4 bg-slate-100 flex justify-center">
              <div
                className="relative bg-white shadow border border-slate-300 w-full max-w-[330px] overflow-hidden flex flex-col justify-between"
                style={{ aspectRatio: '210 / 297' }}
              >
                {previewPaper === 'letterhead' && draft.fullPageImageDataUrl && (
                  <img
                    src={draft.fullPageImageDataUrl}
                    alt="Letterhead Backdrop"
                    className="absolute inset-0 w-full h-full object-fill opacity-75 pointer-events-none"
                  />
                )}
                <div
                  className="relative z-10 w-full bg-blue-500/15 border-b border-dashed border-blue-400 flex items-center justify-center text-[10px] font-semibold text-blue-700"
                  style={{ height: `${Math.max(4, topPct)}%` }}
                >
                  Header ({headerMm} mm)
                </div>

                <div
                  className="relative z-10 flex-1 flex flex-col justify-between py-2"
                  style={{
                    paddingLeft: `${Math.max(2, sidePct)}%`,
                    paddingRight: `${Math.max(2, sidePct)}%`,
                  }}
                >
                  <div className="border border-dashed border-emerald-400 bg-white/85 rounded p-2 space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      Content Area (side: {sideMm} mm)
                    </div>
                    <div
                      className="text-slate-800 border-t border-slate-200 pt-1.5 space-y-1"
                      style={{
                        fontSize: `${fontPx}px`,
                        lineHeight: lineSpacing > 0 ? lineSpacing : 1.35,
                      }}
                    >
                      <div className="flex justify-between">
                        <span>Haemoglobin</span>
                        <span
                          style={{
                            color: sampleLow.color,
                            fontWeight: sampleLow.fontWeight,
                            textDecoration: sampleLow.textDecoration,
                          }}
                        >
                          10.2 {sampleLow.symbol}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Total WBC</span>
                        <span
                          style={{
                            color: sampleHigh.color,
                            fontWeight: sampleHigh.fontWeight,
                            textDecoration: sampleHigh.textDecoration,
                          }}
                        >
                          14500 {sampleHigh.symbol}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Platelet Count</span>
                        <span>2.45</span>
                      </div>
                    </div>
                  </div>

                  <div className={`flex ${signatories.length > 1 ? 'justify-between' : 'justify-end'} gap-3 pt-2`}>
                    {signatories.slice(0, 3).map((sig, idx) => {
                      const showImg =
                        previewPaper === 'letterhead'
                          ? draft.signatureOnLetterhead !== false
                          : draft.signatureOnPlain !== false;
                      const showName =
                        previewPaper === 'letterhead'
                          ? draft.doctorNameOnLetterhead !== false
                          : draft.doctorNameOnPlain !== false;
                      if (!showImg && !showName) return null;
                      if (showImg && !showName && !sig.signatureImageDataUrl) return null;
                      return (
                        <div key={idx} className="text-center text-[9px] text-slate-700">
                          {showImg && (sig.signatureImageDataUrl || showName) && (
                            <div className="h-5 flex items-center justify-center">
                              {sig.signatureImageDataUrl ? (
                                <img src={sig.signatureImageDataUrl} alt="" className="max-h-5 object-contain" />
                              ) : (
                                <span className="text-[8px] italic text-slate-400">Sign</span>
                              )}
                            </div>
                          )}
                          {showName && (
                            <div className="border-t border-slate-400 pt-0.5 font-semibold truncate max-w-[90px]">
                              {sig.title || 'Doctor'}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div
                  className="relative z-10 w-full bg-amber-500/15 border-t border-dashed border-amber-400 flex items-center justify-center text-[10px] font-semibold text-amber-800"
                  style={{ height: `${Math.max(4, botPct)}%` }}
                >
                  Footer ({footerMm} mm)
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-700 p-3 h-[560px] overflow-auto flex justify-center">
              <div
                className="origin-top"
                style={{
                  width: '794px',
                  height: '1123px',
                  transform: 'scale(0.5)',
                  marginBottom: '-560px',
                }}
              >
                <iframe
                  title="Page Setup Live Preview"
                  srcDoc={liveSheetHtml}
                  className="bg-white shadow rounded w-[794px] h-[1123px] border-0"
                />
              </div>
            </div>
          )}
        </div>

        {/* Setup status */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2 text-xs">
          <div className="font-bold text-slate-900">Setup status</div>
          <div className="flex justify-between text-slate-600">
            <span>Letterhead image</span>
            <span className="font-semibold text-slate-900">
              {draft.fullPageImageDataUrl ? 'Uploaded' : 'Not uploaded'}
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Page margins</span>
            <span className="font-semibold text-slate-900">
              {headerMm}mm / {footerMm}mm / {sideMm}mm
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Signature display</span>
            <span className="font-semibold text-slate-900">
              {signatories.length} signatory{signatories.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
