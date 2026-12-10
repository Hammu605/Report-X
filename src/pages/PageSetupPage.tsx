import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Printer, RotateCcw, Save } from 'lucide-react';
import { labApi } from '../lib/api';
import {
  clampFontSizePt,
  clampMarginMm,
  clampWatermarkOpacity,
  getSamplePreviewVisit,
} from '../lib/pageSetupPreview';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type { HeaderStyle, LabSettings, PageOrientation, PaperSize, RowDensity } from '../shared/types';

interface PageSetupPageProps {
  embedded?: boolean;
  initialSettings?: LabSettings;
  onSaved?: (settings: LabSettings) => void;
}

const ACCENT_PRESETS = ['#1E4FC2', '#0F766E', '#7C3AED', '#0F172A', '#BE123C'];
const FONT_OPTIONS = ['Arial', 'Segoe UI', 'Times New Roman', 'Roboto', 'Georgia'];

export default function PageSetupPage({ embedded = false, initialSettings, onSaved }: PageSetupPageProps) {
  const [settings, setSettings] = useState<LabSettings | null>(initialSettings ?? null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [previewLetterhead, setPreviewLetterhead] = useState(true);
  const [previewSignature, setPreviewSignature] = useState(true);
  const [previewDraft, setPreviewDraft] = useState(false);
  const [marginTab, setMarginTab] = useState<'with_lh' | 'without_lh'>('with_lh');

  useEffect(() => {
    if (initialSettings) {
      setSettings(initialSettings);
      setPreviewLetterhead(initialSettings.letterheadDefault);
      setPreviewSignature(initialSettings.showSignatureDefault);
      return;
    }
    labApi
      .getSettings()
      .then((s) => {
        setSettings(s);
        setPreviewLetterhead(s.letterheadDefault);
        setPreviewSignature(s.showSignatureDefault);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load settings'));
  }, [initialSettings]);

  const previewHtml = useMemo(() => {
    if (!settings) return '';
    return buildReportPrintHtml(getSamplePreviewVisit(previewDraft), settings, {
      letterhead: previewLetterhead,
      showSignature: previewSignature,
      layout: 'back_to_back',
    });
  }, [settings, previewLetterhead, previewSignature, previewDraft]);

  if (!settings) {
    return (
      <div className="p-8 text-sm text-slate-400">
        {error ? <span className="text-rose-600">{error}</span> : 'Loading Page Setup Studio...'}
      </div>
    );
  }

  const update = <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => {
    setSettings((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const saved = await labApi.updateSettings(settings);
      setSettings(saved);
      setMessage('Page Setup & Letterhead layout saved.');
      onSaved?.(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save Page Setup');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    update('paperSize', 'A4');
    update('orientation', 'portrait');
    update('marginTopMm', 10);
    update('marginRightMm', 12);
    update('marginBottomMm', 12);
    update('marginLeftMm', 12);
    update('letterheadTopMarginMm', 36);
    update('letterheadRightMarginMm', 12);
    update('letterheadBottomMarginMm', 22);
    update('letterheadLeftMarginMm', 12);
    update('fontFamily', 'Arial');
    update('fontSizePt', 11);
    update('rowDensity', 'normal');
    update('headerStyle', 'classic_split');
    update('accentColor', '#1E4FC2');
  };

  return (
    <div className={embedded ? 'space-y-4' : 'max-w-7xl mx-auto space-y-5 pb-8'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={embedded ? 'text-lg font-bold text-slate-900' : 'text-2xl font-bold text-slate-900'}>
            Page Setup & Letterhead Studio
          </h1>
          <p className="text-xs text-slate-500">
            Configure paper size, 4-side margins, header layout, NABL no., watermark, and dual signatories with live preview
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => labApi.printHtml(previewHtml, { silent: false }).catch((e) => setError(String(e)))}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
          >
            <Printer className="w-3.5 h-3.5" /> Print Test Page
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Page Setup'}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{message}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-4">
          {/* Paper & Margins */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Paper & 4-Side Margins</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Paper Size</label>
                <select
                  value={settings.paperSize}
                  onChange={(e) => update('paperSize', e.target.value as PaperSize)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="A5">A5 (148 × 210 mm)</option>
                  <option value="Letter">Letter (8.5 × 11 in)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Orientation</label>
                <select
                  value={settings.orientation}
                  onChange={(e) => update('orientation', e.target.value as PageOrientation)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </div>

            <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50 w-full">
              <button
                type="button"
                onClick={() => {
                  setMarginTab('with_lh');
                  setPreviewLetterhead(true);
                }}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium ${marginTab === 'with_lh' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                With Letterhead Margins
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarginTab('without_lh');
                  setPreviewLetterhead(false);
                }}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium ${marginTab === 'without_lh' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
              >
                Pre-printed Paper Margins
              </button>
            </div>

            {marginTab === 'with_lh' ? (
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['marginTopMm', 'Top'],
                    ['marginBottomMm', 'Bottom'],
                    ['marginLeftMm', 'Left'],
                    ['marginRightMm', 'Right'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] text-slate-500 mb-1">{label} (mm)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={settings[key]}
                      onChange={(e) => update(key, clampMarginMm(Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ['letterheadTopMarginMm', 'Top'],
                    ['letterheadBottomMarginMm', 'Bottom'],
                    ['letterheadLeftMarginMm', 'Left'],
                    ['letterheadRightMarginMm', 'Right'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-[11px] text-slate-500 mb-1">{label} (mm)</label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={settings[key]}
                      onChange={(e) => update(key, clampMarginMm(Number(e.target.value)))}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Typography & Header Designer */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Typography & Letterhead Designer</h2>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Font Family</label>
                <select
                  value={(settings.fontFamily || 'Arial').split(',')[0].replace(/['"]/g, '').trim()}
                  onChange={(e) => update('fontFamily', e.target.value)}
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Font Size (pt)</label>
                <input
                  type="number"
                  min={8}
                  max={14}
                  value={settings.fontSizePt}
                  onChange={(e) => update('fontSizePt', clampFontSizePt(Number(e.target.value)))}
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Row Density</label>
                <select
                  value={settings.rowDensity}
                  onChange={(e) => update('rowDensity', e.target.value as RowDensity)}
                  className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="compact">Compact</option>
                  <option value="normal">Normal</option>
                  <option value="spacious">Spacious</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Header Style</label>
                <select
                  value={settings.headerStyle}
                  onChange={(e) => update('headerStyle', e.target.value as HeaderStyle)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                >
                  <option value="classic_split">Classic Split</option>
                  <option value="centered">Centered Banner</option>
                  <option value="minimal">Minimal</option>
                  <option value="custom_banner">Custom Image Banner</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Accent Color</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={settings.accentColor || '#1E4FC2'}
                    onChange={(e) => update('accentColor', e.target.value)}
                    className="h-7 w-9 border border-slate-200 rounded cursor-pointer"
                  />
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => update('accentColor', c)}
                      className="w-5 h-5 rounded-full border border-slate-200"
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>
              </div>
            </div>

            {settings.headerStyle === 'custom_banner' && (
              <div className="p-2.5 border border-dashed border-slate-300 rounded-lg flex items-center justify-between">
                <span className="text-xs text-slate-600">
                  {settings.bannerDataUrl ? 'Custom banner uploaded' : 'Upload full-width header banner'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const url = await labApi.pickImageDataUrl();
                      if (url) update('bannerDataUrl', url);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-blue-600 font-medium"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> Choose Image
                  </button>
                  {settings.bannerDataUrl && (
                    <button type="button" onClick={() => update('bannerDataUrl', '')} className="text-xs text-rose-600">
                      Clear
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">NABL / Lab Reg. No.</label>
                <input
                  value={settings.nablNumber}
                  onChange={(e) => update('nablNumber', e.target.value)}
                  placeholder="e.g. MC-4521"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Custom Report Footer</label>
                <input
                  value={settings.footerText}
                  onChange={(e) => update('footerText', e.target.value)}
                  placeholder="End of report disclaimer..."
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          {/* Element Visibility & Dual Signatures */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Elements, Watermark & Signatories</h2>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
              {(
                [
                  ['showQrCode', 'QR Verification Code'],
                  ['showBarcode', 'Patient Barcode'],
                  ['showTestMethod', 'Test Methodology'],
                  ['showPageNumbers', 'Page Numbers'],
                  ['showCollectedReportedTimes', 'Collected/Reported Times'],
                  ['showDraftWatermark', 'DRAFT if Unapproved'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settings[key]}
                    onChange={(e) => update(key, e.target.checked)}
                  />
                  {label}
                </label>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                <span>Watermark Opacity</span>
                <span>{Math.round((settings.watermarkOpacity ?? 0.08) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.03}
                max={0.25}
                step={0.01}
                value={settings.watermarkOpacity ?? 0.08}
                onChange={(e) => update('watermarkOpacity', clampWatermarkOpacity(Number(e.target.value)))}
                className="w-full"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={settings.dualSignatureEnabled}
                  onChange={(e) => update('dualSignatureEnabled', e.target.checked)}
                />
                Enable Dual Signatures (Lab Technician + Pathologist)
              </label>

              {settings.dualSignatureEnabled && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    value={settings.techName}
                    onChange={(e) => update('techName', e.target.value)}
                    placeholder="Technician Name"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                  <input
                    value={settings.techQualification}
                    onChange={(e) => update('techQualification', e.target.value)}
                    placeholder="Qualification (DMLT / BMLT)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                  <div className="col-span-2 flex items-center justify-between px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs">
                    <span className="text-slate-500">
                      {settings.techSignatureDataUrl ? 'Technician signature ready' : 'No technician signature uploaded'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const url = await labApi.pickImageDataUrl();
                          if (url) update('techSignatureDataUrl', url);
                        }}
                        className="text-blue-600 font-medium"
                      >
                        Upload
                      </button>
                      {settings.techSignatureDataUrl && (
                        <button type="button" onClick={() => update('techSignatureDataUrl', '')} className="text-rose-600">
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">Live Report Sheet Preview</span>
            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-slate-600">
                <input
                  type="checkbox"
                  checked={previewLetterhead}
                  onChange={(e) => setPreviewLetterhead(e.target.checked)}
                />
                With Letterhead
              </label>
              <label className="flex items-center gap-1.5 text-slate-600">
                <input
                  type="checkbox"
                  checked={previewSignature}
                  onChange={(e) => setPreviewSignature(e.target.checked)}
                />
                Signatures
              </label>
              <label className="flex items-center gap-1.5 text-amber-700 font-medium">
                <input
                  type="checkbox"
                  checked={previewDraft}
                  onChange={(e) => setPreviewDraft(e.target.checked)}
                />
                Preview DRAFT
              </label>
            </div>
          </div>
          <div className="bg-slate-700 p-4 h-[760px] overflow-auto flex justify-center">
            <iframe
              title="Page Setup Live Preview"
              srcDoc={previewHtml}
              className="bg-white shadow-2xl rounded w-full max-w-[780px] min-h-full border-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
