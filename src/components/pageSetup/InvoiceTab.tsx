import { Plus, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import type { InvoiceHeaderConfig } from '../../shared/types';
import { DEFAULT_INVOICE_LINE } from './stateHelpers';

interface InvoiceTabProps {
  invoiceCfg: InvoiceHeaderConfig;
  setInvoiceCfg: (next: InvoiceHeaderConfig) => void;
  onError: (msg: string | null) => void;
}

export default function InvoiceTab({ invoiceCfg, setInvoiceCfg, onError }: InvoiceTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-4">
        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Invoice Header Styling</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Logo Alignment</label>
              <select
                value={invoiceCfg.logoSide}
                onChange={(e) =>
                  setInvoiceCfg({ ...invoiceCfg, logoSide: e.target.value === 'right' ? 'right' : 'left' })
                }
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Header height (cm)</label>
              <input
                type="number"
                step={0.1}
                min={1}
                max={8}
                value={invoiceCfg.headerHeightCm}
                onChange={(e) =>
                  setInvoiceCfg({
                    ...invoiceCfg,
                    headerHeightCm: Math.min(8, Math.max(1, Number(e.target.value) || 2.6)),
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Inner margin (mm)</label>
              <input
                type="number"
                min={0}
                max={25}
                value={invoiceCfg.headerPaddingMm}
                onChange={(e) =>
                  setInvoiceCfg({
                    ...invoiceCfg,
                    headerPaddingMm: Math.min(25, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 text-xs">
            <span className="text-slate-600">
              {invoiceCfg.logoImageDataUrl ? 'Invoice logo uploaded' : 'No invoice logo uploaded'}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const url = await labApi.pickImageDataUrl();
                    if (url) setInvoiceCfg({ ...invoiceCfg, logoImageDataUrl: url });
                  } catch (e) {
                    onError(e instanceof Error ? e.message : 'Failed to pick invoice logo');
                  }
                }}
                className="text-blue-600 font-medium"
              >
                Upload Logo
              </button>
              {invoiceCfg.logoImageDataUrl && (
                <button
                  type="button"
                  onClick={() => setInvoiceCfg({ ...invoiceCfg, logoImageDataUrl: '' })}
                  className="text-rose-600"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Header text lines</h2>
            <button
              type="button"
              onClick={() =>
                setInvoiceCfg({
                  ...invoiceCfg,
                  headerTexts: [...invoiceCfg.headerTexts, DEFAULT_INVOICE_LINE('New Header Line')],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded-lg text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add Line
            </button>
          </div>

          <div className="space-y-2.5">
            {invoiceCfg.headerTexts.map((line, idx) => (
              <div key={idx} className="border border-slate-200 rounded-lg p-2.5 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={line.text}
                    onChange={(e) => {
                      const next = invoiceCfg.headerTexts.map((l, i) =>
                        i === idx ? { ...l, text: e.target.value } : l,
                      );
                      setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                    }}
                    className="flex-1 px-2.5 py-1 border border-slate-200 rounded text-xs"
                    placeholder="Header line text"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setInvoiceCfg({
                        ...invoiceCfg,
                        headerTexts: invoiceCfg.headerTexts.filter((_, i) => i !== idx),
                      })
                    }
                    className="text-rose-600 px-2 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <input
                    type="number"
                    min={9}
                    max={28}
                    value={line.fontSizePx}
                    onChange={(e) => {
                      const next = invoiceCfg.headerTexts.map((l, i) =>
                        i === idx
                          ? { ...l, fontSizePx: Math.min(28, Math.max(9, Number(e.target.value) || 12)) }
                          : l,
                      );
                      setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                    }}
                    className="w-16 px-2 py-1 border border-slate-200 rounded text-xs"
                    title="Font size (px)"
                  />
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={line.bold}
                      onChange={(e) => {
                        const next = invoiceCfg.headerTexts.map((l, i) =>
                          i === idx ? { ...l, bold: e.target.checked } : l,
                        );
                        setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                      }}
                    />
                    B
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={line.italic}
                      onChange={(e) => {
                        const next = invoiceCfg.headerTexts.map((l, i) =>
                          i === idx ? { ...l, italic: e.target.checked } : l,
                        );
                        setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                      }}
                    />
                    I
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={line.underline}
                      onChange={(e) => {
                        const next = invoiceCfg.headerTexts.map((l, i) =>
                          i === idx ? { ...l, underline: e.target.checked } : l,
                        );
                        setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                      }}
                    />
                    U
                  </label>
                  <select
                    value={line.align}
                    onChange={(e) => {
                      const align = (e.target.value === 'center' || e.target.value === 'right'
                        ? e.target.value
                        : 'left') as 'left' | 'center' | 'right';
                      const next = invoiceCfg.headerTexts.map((l, i) => (i === idx ? { ...l, align } : l));
                      setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                    }}
                    className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                  <input
                    type="color"
                    value={line.color}
                    onChange={(e) => {
                      const next = invoiceCfg.headerTexts.map((l, i) =>
                        i === idx ? { ...l, color: e.target.value } : l,
                      );
                      setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                    }}
                    className="w-7 h-6 border border-slate-200 rounded cursor-pointer"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="text-xs font-bold text-slate-800">Invoice Header Preview</div>
        <div
          className="border border-slate-300 rounded bg-white flex items-center justify-between gap-3"
          style={{
            flexDirection: invoiceCfg.logoSide === 'right' ? 'row-reverse' : 'row',
            minHeight: `${invoiceCfg.headerHeightCm}cm`,
            padding: `${invoiceCfg.headerPaddingMm}mm`,
          }}
        >
          {invoiceCfg.logoImageDataUrl ? (
            <img src={invoiceCfg.logoImageDataUrl} alt="Logo" className="max-h-14 max-w-[110px] object-contain" />
          ) : (
            <div className="w-12 h-12 rounded bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">
              Logo
            </div>
          )}
          <div className="flex-1 space-y-0.5">
            {invoiceCfg.headerTexts.map((line, i) => (
              <div
                key={i}
                style={{
                  fontSize: `${line.fontSizePx}px`,
                  fontWeight: line.bold ? 700 : 400,
                  fontStyle: line.italic ? 'italic' : 'normal',
                  textDecoration: line.underline ? 'underline' : 'none',
                  textAlign: line.align,
                  color: line.color,
                }}
              >
                {line.text || ' '}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
