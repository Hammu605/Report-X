import { useMemo, useState } from 'react';
import { Barcode, Download, Printer, RefreshCw, Save } from 'lucide-react';
import BufferedNumberInput from '../BufferedNumberInput';
import { labApi } from '../../lib/api';
import { renderCode128Svg } from '../../shared/codes';
import { parseBarcodeSheetDefaults } from '../../shared/partnerPricing';
import type { BarcodeSheetDefaults } from '../../shared/types';

function escHtml(v: string): string {
  return String(v ?? '').replace(/[&<>"']/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : '&#39;',
  );
}

export function buildSequentialBarcodeSheetHtml(
  startNumber: number,
  endNumber: number,
  cfg: BarcodeSheetDefaults,
): string {
  const safeStart = Math.max(1, Math.floor(startNumber));
  const safeEnd = Math.max(safeStart, Math.min(safeStart + 999, Math.floor(endNumber)));
  const perPage = Math.max(1, cfg.rows * cfg.cols);

  const codes: string[] = [];
  for (let n = safeStart; n <= safeEnd; n++) {
    codes.push(String(n));
  }

  const pages: string[] = [];
  for (let offset = 0; offset < codes.length; offset += perPage) {
    const slice = codes.slice(offset, offset + perPage);
    const cells = slice
      .map((code) => {
        const barW = Math.max(0.75, Math.min(2.0, (cfg.barcodeWidthMm || 55) / 62));
        const svg = renderCode128Svg(code, {
          height: Math.round((cfg.barcodeHeightMm || 15) * 2.2),
          showText: true,
          barWidth: barW,
        });
        return `
          <div style="width:${cfg.labelWidthMm}mm;height:${cfg.labelHeightMm}mm;border:0.35pt dashed #cbd5e1;border-radius:1.5mm;padding:1.5mm 2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;text-align:center;">
            ${cfg.customLabName.trim() ? `<div style="font-size:7pt;font-weight:700;color:#0f172a;margin-bottom:1mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${escHtml(cfg.customLabName.trim())}</div>` : ''}
            <div style="max-width:100%;overflow:hidden;">${svg}</div>
          </div>
        `;
      })
      .join('');

    pages.push(`
      <div style="width:210mm;min-height:297mm;padding-top:${cfg.topMarginMm}mm;padding-left:${cfg.leftMarginMm}mm;box-sizing:border-box;${offset > 0 ? 'page-break-before:always;' : ''}">
        <div style="display:grid;grid-template-columns:repeat(${cfg.cols}, ${cfg.labelWidthMm}mm);column-gap:${cfg.colGapMm}mm;row-gap:${cfg.rowGapMm}mm;">
          ${cells}
        </div>
      </div>
    `);
  }

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Barcode Labels ${safeStart}-${safeEnd}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #fff; color: #0f172a; }
    @media print { div[style*="dashed"] { border-color: transparent !important; } }
  </style>
</head>
<body>${pages.join('')}</body>
</html>`;
}

interface BarcodeGeneratorSectionProps {
  labName: string;
  barcodeSheetJson?: string;
  onChangeJson: (nextJson: string) => void;
  saving: boolean;
  onSaveDefaults: (cfg?: BarcodeSheetDefaults) => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string | null) => void;
}

export default function BarcodeGeneratorSection({
  labName,
  barcodeSheetJson,
  onChangeJson,
  saving,
  onSaveDefaults,
  onToast,
  onError,
}: BarcodeGeneratorSectionProps) {
  const cfg = parseBarcodeSheetDefaults(barcodeSheetJson, labName);
  const suggestedStart = Math.max(100001, (cfg.lastEndNumber || 100000) + 1);
  const [startNumber, setStartNumber] = useState<number>(suggestedStart);
  const [endNumber, setEndNumber] = useState<number>(suggestedStart + 20);
  const [busy, setBusy] = useState(false);

  const quantity = Math.max(1, endNumber - startNumber + 1);
  const previewCodes = useMemo(() => {
    const out: string[] = [];
    const maxPreview = Math.min(cfg.rows * cfg.cols, Math.min(21, quantity));
    for (let i = 0; i < maxPreview; i++) {
      out.push(String(startNumber + i));
    }
    return out;
  }, [startNumber, quantity, cfg.rows, cfg.cols]);

  const updateCfg = (patch: Partial<BarcodeSheetDefaults>) => {
    const next: BarcodeSheetDefaults = { ...cfg, ...patch };
    onChangeJson(JSON.stringify(next));
  };

  const applyPreset = (preset: '2x5' | '3x7' | 'custom') => {
    if (preset === '2x5') {
      updateCfg({
        preset: '2x5',
        rows: 5,
        cols: 2,
        labelWidthMm: 85,
        labelHeightMm: 48,
        topMarginMm: 12,
        leftMarginMm: 12,
        colGapMm: 8,
        rowGapMm: 6,
      });
    } else if (preset === '3x7') {
      updateCfg({
        preset: '3x7',
        rows: 7,
        cols: 3,
        labelWidthMm: 62,
        labelHeightMm: 36,
        topMarginMm: 12,
        leftMarginMm: 8,
        colGapMm: 4,
        rowGapMm: 4,
      });
    } else {
      updateCfg({ preset: 'custom' });
    }
  };

  const handleOutput = async (mode: 'print' | 'pdf') => {
    setErrorNull();
    setBusy(true);
    try {
      const html = buildSequentialBarcodeSheetHtml(startNumber, endNumber, cfg);
      if (mode === 'print') {
        await labApi.printHtml(html, { silent: false });
        onToast(`Sent ${quantity} barcode sticker(s) (${startNumber}-${endNumber}) to printer.`);
      } else {
        const res = await labApi.exportPdf(html, `barcodes-${startNumber}-${endNumber}.pdf`);
        if (res.saved) {
          onToast(`Saved barcode sheet PDF to ${res.filePath}`);
        }
      }
      const nextCfg = { ...cfg, lastEndNumber: Math.max(cfg.lastEndNumber, endNumber) };
      onChangeJson(JSON.stringify(nextCfg));
      await onSaveDefaults(nextCfg);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Barcode output failed');
    } finally {
      setBusy(false);
    }
  };

  const setErrorNull = () => onError(null);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Barcode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Barcode Generator</h2>
              <p className="text-xs text-slate-500">
                Print sequential Code-128 tube stickers on A4 sheets for sample collection &amp; partner bookings
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSaveDefaults(cfg)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save as default
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleOutput('print')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700"
            >
              <Printer className="w-3.5 h-3.5" /> Print Labels
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleOutput('pdf')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF ({quantity})
            </button>
          </div>
        </div>

        {/* Sequential Range Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Start Number</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              required
              value={startNumber}
              ariaLabel="Start Number"
              onValueChange={(s) => {
                if (s === null) return;
                const safe = Math.max(1, s);
                setStartNumber(safe);
                if (endNumber < safe) setEndNumber(safe + 9);
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">End Number</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={startNumber}
              required
              value={endNumber}
              ariaLabel="End Number"
              onValueChange={(end) => {
                if (end === null) return;
                setEndNumber(Math.max(startNumber, Math.min(startNumber + 500, end)));
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Quantity (Max 500)</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              max={500}
              required
              value={quantity}
              ariaLabel="Quantity"
              onValueChange={(q) => {
                if (q === null) return;
                setEndNumber(startNumber + Math.max(1, Math.min(500, q)) - 1);
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
            />
          </div>
          <div className="pb-1">
            <button
              type="button"
              onClick={() => {
                const nextS = Math.max(100001, (cfg.lastEndNumber || 100000) + 1);
                setStartNumber(nextS);
                setEndNumber(nextS + quantity - 1);
              }}
              className="w-full px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700"
            >
              Suggested next start: {Math.max(100001, (cfg.lastEndNumber || 100000) + 1)}
            </button>
          </div>
        </div>

        {/* Presets & Lab Name */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-7">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Sheet Preset Layout</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: '2x5' as const, label: 'A4 — 2 × 5 (10/sheet)' },
                { id: '3x7' as const, label: 'A4 — 3 × 7 (21/sheet)' },
                { id: 'custom' as const, label: 'Custom Grid' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                    cfg.preset === p.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="md:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Lab Name on Label</label>
            <input
              value={cfg.customLabName}
              onChange={(e) => updateCfg({ customLabName: e.target.value })}
              placeholder={labName || 'Leave blank to hide lab title'}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>
        </div>

        {/* Custom Dimensions */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Rows / Sheet</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              max={15}
              required
              value={cfg.rows}
              ariaLabel="Rows per sheet"
              onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', rows: n })}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Cols / Sheet</label>
            <BufferedNumberInput
              allowDecimal={false}
              min={1}
              max={8}
              required
              value={cfg.cols}
              ariaLabel="Cols per sheet"
              onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', cols: n })}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Label W × H (mm)</label>
            <div className="flex gap-1">
              <BufferedNumberInput
                min={20}
                required
                value={cfg.labelWidthMm}
                ariaLabel="Label width mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', labelWidthMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
              <BufferedNumberInput
                min={15}
                required
                value={cfg.labelHeightMm}
                ariaLabel="Label height mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', labelHeightMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Top / Left Margin (mm)</label>
            <div className="flex gap-1">
              <BufferedNumberInput
                min={0}
                required
                value={cfg.topMarginMm}
                ariaLabel="Top margin mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', topMarginMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
              <BufferedNumberInput
                min={0}
                required
                value={cfg.leftMarginMm}
                ariaLabel="Left margin mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', leftMarginMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Col / Row Gap (mm)</label>
            <div className="flex gap-1">
              <BufferedNumberInput
                min={0}
                required
                value={cfg.colGapMm}
                ariaLabel="Column gap mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', colGapMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
              <BufferedNumberInput
                min={0}
                required
                value={cfg.rowGapMm}
                ariaLabel="Row gap mm"
                onValueChange={(n) => n !== null && updateCfg({ preset: 'custom', rowGapMm: n })}
                className="w-full px-2 py-1.5 border border-slate-200 rounded-lg"
                showRequiredHint={false}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Sheet Grid Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Sheet Preview (First {previewCodes.length} of {quantity} stickers • {Math.ceil(quantity / (cfg.rows * cfg.cols))} A4 page(s))
          </h3>
          <span className="text-[11px] text-slate-400">
            Grid {cfg.cols} × {cfg.rows}
          </span>
        </div>

        <div
          className="grid gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200"
          style={{ gridTemplateColumns: `repeat(${Math.min(4, cfg.cols)}, minmax(0, 1fr))` }}
        >
          {previewCodes.map((code) => (
            <div
              key={code}
              className="bg-white border border-dashed border-slate-300 rounded-lg p-2.5 flex flex-col items-center justify-center text-center"
            >
              {cfg.customLabName.trim() && (
                <div className="text-[10px] font-bold text-slate-800 truncate max-w-full mb-1">
                  {cfg.customLabName.trim()}
                </div>
              )}
              <div
                className="max-w-full overflow-hidden"
                dangerouslySetInnerHTML={{
                  __html: renderCode128Svg(code, { height: 24, showText: true, barWidth: 0.9 }),
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
