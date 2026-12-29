import { ImagePlus, Trash2 } from 'lucide-react';
import BufferedNumberInput from '../BufferedNumberInput';
import { labApi } from '../../lib/api';
import { clampWatermarkOpacity } from '../../lib/pageSetupPreview';
import type { LabSettings, WatermarkMode } from '../../shared/types';
import { WATERMARK_FONT_OPTIONS } from './stateHelpers';

interface WatermarkTabProps {
  draft: LabSettings;
  updateField: <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => void;
  onError: (msg: string | null) => void;
}

const COLOR_PRESETS = ['#64748b', '#1e4fc2', '#dc2626', '#0f766e', '#0f172a'] as const;

export default function WatermarkTab({ draft, updateField, onError }: WatermarkTabProps) {
  const mode: WatermarkMode = draft.watermarkMode ?? 'off';
  const wmText = draft.watermarkText ?? '';
  const wmFont = draft.watermarkFontFamily ?? 'Arial, Helvetica, sans-serif';
  const wmSize = draft.watermarkFontSizePx ?? 48;
  const wmWeight = draft.watermarkFontWeight ?? 'bold';
  const wmColor = draft.watermarkColor ?? '#64748b';
  const wmAngle = draft.watermarkAngleDeg ?? -32;
  const wmOpacity = clampWatermarkOpacity(draft.watermarkOpacity ?? 0.08);

  const setMode = (nextMode: WatermarkMode) => {
    updateField('watermarkMode', nextMode);
    updateField('watermarkEnabled', nextMode !== 'off');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-4">
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Watermark Studio</h2>
            <p className="text-[11px] text-slate-500">
              Choose whether printed reports carry no watermark, custom styled text, or an image watermark. You can also turn watermarks ON/OFF per print right in Print Preview.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['off', 'Off (Clean Report)'],
                ['text', 'Custom Text'],
                ['image', 'Image / Logo'],
              ] as Array<[WatermarkMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  mode === id
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'text' && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Watermark Text</label>
                <input
                  value={wmText}
                  onChange={(e) => updateField('watermarkText', e.target.value)}
                  placeholder={draft.labName || 'e.g. CONFIDENTIAL / ORIGINAL'}
                  className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Font Family</label>
                  <select
                    value={wmFont}
                    onChange={(e) => updateField('watermarkFontFamily', e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    {WATERMARK_FONT_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f.split(',')[0]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Font Size (px)</label>
                  <BufferedNumberInput
                    allowDecimal={false}
                    min={18}
                    max={110}
                    required
                    value={wmSize}
                    ariaLabel="Watermark font size"
                    onValueChange={(n) =>
                      n !== null && updateField('watermarkFontSizePx', Math.min(110, Math.max(18, n)))
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Weight</label>
                  <select
                    value={wmWeight}
                    onChange={(e) =>
                      updateField('watermarkFontWeight', e.target.value === 'normal' ? 'normal' : 'bold')
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="bold">Bold</option>
                    <option value="normal">Regular</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Colour</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    value={wmColor}
                    onChange={(e) => updateField('watermarkColor', e.target.value)}
                    className="w-9 h-7 border border-slate-200 rounded cursor-pointer"
                  />
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateField('watermarkColor', hex)}
                      className={`w-6 h-6 rounded-full border-2 ${
                        wmColor.toLowerCase() === hex ? 'border-slate-900 scale-110' : 'border-slate-200'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {mode === 'image' && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const url = await labApi.pickImageDataUrl();
                      if (url) updateField('watermarkDataUrl', url);
                    } catch (e) {
                      onError(e instanceof Error ? e.message : 'Failed to pick watermark image');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                  {draft.watermarkDataUrl ? 'Replace Watermark Image' : 'Upload Watermark Image'}
                </button>
                {draft.logoDataUrl && draft.watermarkDataUrl !== draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateField('watermarkDataUrl', draft.logoDataUrl)}
                    className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
                  >
                    Use Lab Logo
                  </button>
                )}
                {draft.watermarkDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateField('watermarkDataUrl', '')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 text-rose-600 rounded-lg text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {mode !== 'off' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Angle</span>
                  <span>{wmAngle}°</span>
                </div>
                <input
                  type="range"
                  min={-75}
                  max={75}
                  value={wmAngle}
                  onChange={(e) => updateField('watermarkAngleDeg', Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                  <span>Opacity</span>
                  <span>{Math.round(wmOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.03}
                  max={0.25}
                  step={0.01}
                  value={wmOpacity}
                  onChange={(e) => updateField('watermarkOpacity', clampWatermarkOpacity(Number(e.target.value)))}
                  className="w-full"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={draft.showDraftWatermark !== false}
                onChange={(e) => updateField('showDraftWatermark', e.target.checked)}
              />
              Show <strong className="text-rose-600">DRAFT / UNAPPROVED</strong> overlay automatically on unapproved reports
            </label>
          </div>
        </section>
      </div>

      {/* Live Watermark Preview */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="text-xs font-bold text-slate-800">Watermark Preview</div>
        <div
          className="relative bg-white border border-slate-300 rounded shadow-inner mx-auto max-w-[300px] overflow-hidden flex items-center justify-center p-5"
          style={{ aspectRatio: '210 / 297' }}
        >
          <div className="w-full space-y-2 text-[10px] text-slate-400 select-none">
            <div className="h-3 bg-slate-100 rounded w-3/4" />
            <div className="h-2 bg-slate-100 rounded w-full" />
            <div className="h-2 bg-slate-100 rounded w-5/6" />
            <div className="h-2 bg-slate-100 rounded w-full" />
            <div className="h-2 bg-slate-100 rounded w-2/3" />
          </div>

          {mode === 'text' && wmText.trim() && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
              style={{ opacity: wmOpacity }}
            >
              <span
                style={{
                  transform: `rotate(${wmAngle}deg)`,
                  fontFamily: wmFont,
                  fontSize: `${Math.round(wmSize * 0.45)}px`,
                  fontWeight: wmWeight === 'normal' ? 400 : 800,
                  color: wmColor,
                  whiteSpace: 'nowrap',
                }}
              >
                {wmText}
              </span>
            </div>
          )}

          {mode === 'image' && (draft.watermarkDataUrl || draft.logoDataUrl) && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              style={{ opacity: wmOpacity }}
            >
              <img
                src={draft.watermarkDataUrl || draft.logoDataUrl}
                alt="Watermark"
                className="w-36 object-contain"
                style={{ transform: `rotate(${wmAngle}deg)` }}
              />
            </div>
          )}

          {mode === 'off' && (
            <span className="absolute bottom-3 text-[10px] text-slate-400">Clean print (no custom watermark)</span>
          )}
        </div>
      </div>
    </div>
  );
}
