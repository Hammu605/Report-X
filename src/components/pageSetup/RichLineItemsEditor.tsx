import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Italic,
  Plus,
  Trash2,
  Type,
  Underline,
} from 'lucide-react';
import type { InvoiceHeaderLine } from '../../shared/types';
import {
  DEFAULT_INVOICE_LINE,
  INVOICE_FONT_OPTIONS,
  INVOICE_FONT_SIZE_OPTIONS,
} from './stateHelpers';

const COLOR_CHIPS = ['#0f172a', '#1e4fc2', '#dc2626', '#0f766e', '#7c3aed', '#475569'] as const;

interface RichLineItemsEditorProps {
  title: string;
  subtitle: string;
  lines: InvoiceHeaderLine[];
  placeholderPrefix: string;
  emptyLabel: string;
  addButtonLabel: string;
  onChange: (next: InvoiceHeaderLine[]) => void;
  defaultNewLine?: () => InvoiceHeaderLine;
  extraEmptyAction?: { label: string; onClick: () => void };
  parallel2Col?: boolean;
}

export default function RichLineItemsEditor({
  title,
  subtitle,
  lines,
  placeholderPrefix,
  emptyLabel,
  addButtonLabel,
  onChange,
  defaultNewLine,
  extraEmptyAction,
  parallel2Col = false,
}: RichLineItemsEditorProps) {
  const updateLine = (idx: number, patch: Partial<InvoiceHeaderLine>) => {
    onChange(lines.map((line, i) => (i === idx ? { ...line, ...patch } : line)));
  };

  const moveLine = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= lines.length) return;
    const copy = [...lines];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    onChange(copy);
  };

  const addLine = () => {
    const item = defaultNewLine ? defaultNewLine() : DEFAULT_INVOICE_LINE('');
    onChange([...lines, item]);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={addLine}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700"
        >
          <Plus className="w-3.5 h-3.5" /> {addButtonLabel}
        </button>
      </div>

      {lines.length === 0 ? (
        <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center space-y-2.5 bg-slate-50/50">
          <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Type className="w-4 h-4" />
          </div>
          <div className="text-xs font-medium text-slate-600">{emptyLabel}</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {addButtonLabel}
            </button>
            {extraEmptyAction && (
              <button
                type="button"
                onClick={extraEmptyAction.onClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                {extraEmptyAction.label}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {lines.map((line, idx) => (
            <div
              key={idx}
              className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/60"
            >
              {parallel2Col && (
                <span
                  className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700 shrink-0"
                  title="Lines pair side-by-side: 1 & 2 on Row 1, 3 & 4 on Row 2"
                >
                  Row {Math.floor(idx / 2) + 1} • {idx % 2 === 0 ? 'Left' : 'Right'}
                </span>
              )}
              <input
                type="text"
                value={line.text}
                onChange={(e) => updateLine(idx, { text: e.target.value })}
                placeholder={`${placeholderPrefix} ${idx + 1}...`}
                className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />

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
                  disabled={idx === lines.length - 1}
                  onClick={() => moveLine(idx, 1)}
                  className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 disabled:opacity-35 hover:bg-slate-100"
                  title="Move down"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(lines.filter((_, i) => i !== idx))}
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
  );
}
