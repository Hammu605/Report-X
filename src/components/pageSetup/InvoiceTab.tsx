import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ImagePlus,
  Italic,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Type,
  Underline,
} from 'lucide-react';
import { labApi } from '../../lib/api';
import type { InvoiceHeaderConfig, InvoiceHeaderLine } from '../../shared/types';
import {
  DEFAULT_INVOICE_LINE,
  INVOICE_FONT_OPTIONS,
  INVOICE_FONT_SIZE_OPTIONS,
  INVOICE_HEIGHT_CM_OPTIONS,
  INVOICE_MARGIN_MM_OPTIONS,
} from './stateHelpers';

interface InvoiceTabProps {
  invoiceCfg: InvoiceHeaderConfig;
  setInvoiceCfg: (next: InvoiceHeaderConfig) => void;
  onError: (msg: string | null) => void;
  onSave?: () => Promise<void> | void;
  onPersistPatch?: (patch: Partial<import('../../shared/types').LabSettings>, toastMsg: string) => Promise<void>;
  saving?: boolean;
}

const COLOR_CHIPS = ['#0f172a', '#1e4fc2', '#dc2626', '#0f766e', '#7c3aed', '#475569'] as const;

export default function InvoiceTab({
  invoiceCfg,
  setInvoiceCfg,
  onError,
  onSave,
  onPersistPatch,
  saving = false,
}: InvoiceTabProps) {
  const handlePickLogo = async () => {
    onError(null);
    const dataUrl = await labApi.pickImageDataUrl();
    if (!dataUrl) return;
    const nextCfg = { ...invoiceCfg, logoImageDataUrl: dataUrl };
    if (onPersistPatch) {
      await onPersistPatch({ invoiceHeaderJson: JSON.stringify(nextCfg) }, 'Invoice logo saved for all bills & receipts.');
    } else {
      setInvoiceCfg(nextCfg);
    }
  };

  const updateLine = (idx: number, patch: Partial<InvoiceHeaderLine>) => {
    setInvoiceCfg({
      ...invoiceCfg,
      headerTexts: invoiceCfg.headerTexts.map((line, i) => (i === idx ? { ...line, ...patch } : line)),
    });
  };

  const moveLine = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= invoiceCfg.headerTexts.length) return;
    const copy = [...invoiceCfg.headerTexts];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setInvoiceCfg({ ...invoiceCfg, headerTexts: copy });
  };

  const addLine = () => {
    setInvoiceCfg({
      ...invoiceCfg,
      headerTexts: [...invoiceCfg.headerTexts, DEFAULT_INVOICE_LINE('')],
    });
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Header Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Header Configuration</h2>
            <p className="text-xs text-slate-500">
              Configure your receipt / bill header height, margin, logo placement, and rich text lines
            </p>
          </div>
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Invoice Settings
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Header Height</label>
            <select
              value={invoiceCfg.headerHeightCm}
              onChange={(e) =>
                setInvoiceCfg({ ...invoiceCfg, headerHeightCm: Number(e.target.value) || 2.5 })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {!INVOICE_HEIGHT_CM_OPTIONS.includes(invoiceCfg.headerHeightCm as never) && (
                <option value={invoiceCfg.headerHeightCm}>{invoiceCfg.headerHeightCm} cm</option>
              )}
              {INVOICE_HEIGHT_CM_OPTIONS.map((cm) => (
                <option key={cm} value={cm}>
                  {cm} cm
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Header Margin</label>
            <select
              value={invoiceCfg.headerPaddingMm}
              onChange={(e) =>
                setInvoiceCfg({ ...invoiceCfg, headerPaddingMm: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {!INVOICE_MARGIN_MM_OPTIONS.includes(invoiceCfg.headerPaddingMm as never) && (
                <option value={invoiceCfg.headerPaddingMm}>{invoiceCfg.headerPaddingMm} mm</option>
              )}
              {INVOICE_MARGIN_MM_OPTIONS.map((mm) => (
                <option key={mm} value={mm}>
                  {mm} mm
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Logo Image</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePickLogo}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                {invoiceCfg.logoImageDataUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {invoiceCfg.logoImageDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCfg = { ...invoiceCfg, logoImageDataUrl: '' };
                    if (onPersistPatch) {
                      void onPersistPatch({ invoiceHeaderJson: JSON.stringify(nextCfg) }, 'Invoice logo removed.');
                    } else {
                      setInvoiceCfg(nextCfg);
                    }
                  }}
                  className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                  title="Remove logo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {invoiceCfg.logoImageDataUrl && (
              <div className="mt-2 p-2 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-2">
                <img
                  src={invoiceCfg.logoImageDataUrl}
                  alt="Current logo"
                  className="h-10 max-w-[90px] object-contain"
                />
                <span className="text-[11px] text-slate-500">Current logo</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Logo Position</label>
            <div className="grid grid-cols-2 rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              {(['left', 'right'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setInvoiceCfg({ ...invoiceCfg, logoSide: side })}
                  className={`py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                    invoiceCfg.logoSide === side
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Header Text Items */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Header Text Items</h3>
            <p className="text-xs text-slate-500">
              Add custom lab title, tagline, address, or phone rows with font, size, color, and alignment
            </p>
          </div>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700"
          >
            <Plus className="w-3.5 h-3.5" /> Add Text Item
          </button>
        </div>

        {invoiceCfg.headerTexts.length === 0 ? (
          <div className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center space-y-2.5 bg-slate-50/50">
            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Type className="w-5 h-5" />
            </div>
            <div className="text-xs font-medium text-slate-600">No invoice header text items configured</div>
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add Your First Text Item
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {invoiceCfg.headerTexts.map((line, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60"
              >
                <input
                  value={line.text}
                  onChange={(e) => updateLine(idx, { text: e.target.value })}
                  placeholder={`Header line ${idx + 1}...`}
                  className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                />

                {/* Alignment segmented toggle */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  {[
                    { id: 'left' as const, Icon: AlignLeft },
                    { id: 'center' as const, Icon: AlignCenter },
                    { id: 'right' as const, Icon: AlignRight },
                  ].map(({ id, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => updateLine(idx, { align: id })}
                      className={`p-1.5 rounded ${
                        line.align === id ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800'
                      }`}
                      title={`Align ${id}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>

                {/* Bold / Italic / Underline segmented toggles */}
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => updateLine(idx, { bold: !line.bold })}
                    className={`p-1.5 rounded ${line.bold ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                    title="Bold"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLine(idx, { italic: !line.italic })}
                    className={`p-1.5 rounded ${line.italic ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                    title="Italic"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLine(idx, { underline: !line.underline })}
                    className={`p-1.5 rounded ${line.underline ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                    title="Underline"
                  >
                    <Underline className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Color Picker + Quick Swatches */}
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    value={line.color}
                    onChange={(e) => updateLine(idx, { color: e.target.value })}
                    className="w-7 h-7 rounded-full border border-slate-200 cursor-pointer p-0 bg-white"
                    title="Text color"
                  />
                  {COLOR_CHIPS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => updateLine(idx, { color: c })}
                      className={`w-3.5 h-3.5 rounded-full border ${
                        line.color.toLowerCase() === c ? 'ring-2 ring-blue-500 ring-offset-1' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: c }}
                      title={c}
                    />
                  ))}
                </div>

                {/* Font Family Selector */}
                <select
                  value={line.fontFamily || 'Arial'}
                  onChange={(e) => updateLine(idx, { fontFamily: e.target.value })}
                  className="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  title="Font family"
                >
                  {INVOICE_FONT_OPTIONS.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>

                {/* Font Size Dropdown (up to 72px like Reportify Pro!) */}
                <select
                  value={line.fontSizePx}
                  onChange={(e) => updateLine(idx, { fontSizePx: Number(e.target.value) || 14 })}
                  className="px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  title="Font size (px)"
                >
                  {!INVOICE_FONT_SIZE_OPTIONS.includes(line.fontSizePx as never) && (
                    <option value={line.fontSizePx}>{line.fontSizePx}px</option>
                  )}
                  {INVOICE_FONT_SIZE_OPTIONS.map((px) => (
                    <option key={px} value={px}>
                      {px}px
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1 ml-auto">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveLine(idx, -1)}
                    className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-35 hover:bg-slate-100"
                    title="Move up"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === invoiceCfg.headerTexts.length - 1}
                    onClick={() => moveLine(idx, 1)}
                    className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-35 hover:bg-slate-100"
                    title="Move down"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setInvoiceCfg({
                        ...invoiceCfg,
                        headerTexts: invoiceCfg.headerTexts.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                    title="Delete line"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Full-width Header Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Header Preview</h3>
          <span className="text-[11px] text-slate-400">
            Height {invoiceCfg.headerHeightCm}cm • Margin {invoiceCfg.headerPaddingMm}mm
          </span>
        </div>

        <div className="border border-slate-300 rounded-lg bg-white p-4">
          <div
            className="border-b-2 border-slate-900 flex items-center justify-between gap-4"
            style={{
              minHeight: `${invoiceCfg.headerHeightCm}cm`,
              padding: `${invoiceCfg.headerPaddingMm}mm`,
              flexDirection: invoiceCfg.logoSide === 'right' ? 'row-reverse' : 'row',
            }}
          >
            {invoiceCfg.logoImageDataUrl && (
              <img
                src={invoiceCfg.logoImageDataUrl}
                alt="Invoice Header Logo"
                style={{
                  maxHeight: `${Math.round(Math.max(1.2, invoiceCfg.headerHeightCm) * 32)}px`,
                  maxWidth: '190px',
                  width: 'auto',
                  objectFit: 'contain',
                }}
              />
            )}
            <div className="flex-1">
              {invoiceCfg.headerTexts.map((line, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: `${line.fontSizePx}px`,
                    fontFamily: line.fontFamily ? `'${line.fontFamily}', Arial, sans-serif` : undefined,
                    fontWeight: line.bold ? 700 : 400,
                    fontStyle: line.italic ? 'italic' : 'normal',
                    textDecoration: line.underline ? 'underline' : 'none',
                    textAlign: line.align,
                    color: line.color,
                    lineHeight: 1.25,
                  }}
                >
                  {line.text || '\u00A0'}
                </div>
              ))}
              {!invoiceCfg.logoImageDataUrl && invoiceCfg.headerTexts.length === 0 && (
                <div className="text-center text-xs text-slate-400 py-4">
                  Upload a logo and add header text items above to preview your receipt header.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
