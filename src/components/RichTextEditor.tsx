import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  List,
  ListOrdered,
  MoreHorizontal,
  Redo2,
  RemoveFormatting,
  Table2,
  Underline,
  Undo2,
} from 'lucide-react';
import { looksLikeRichHtml, sanitizeRichHtml } from '../shared/templates/helpers';

const FONT_SIZES = ['12px', '13px', '14px', '16px', '18px', '20px', '24px'] as const;

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  disabled?: boolean;
  minHeightPx?: number;
  ariaLabel?: string;
}

function normalizeInitialHtml(raw: string): string {
  const txt = raw ?? '';
  if (!txt.trim()) return '';
  if (looksLikeRichHtml(txt)) return sanitizeRichHtml(txt);
  return txt
    .split(/\r?\n/)
    .map((line) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
    .join('<br />');
}

/**
 * Word-style rich text editor mirroring Reportify Pro (`End-of-report summary`,
 * parameter `Interpretation`, and `Plain Text` reports) with Undo/Redo, font size,
 * Bold/Italic/Underline, alignment, bullet/numbered lists, and table insertion.
 */
export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write formatted summary, clinical note, or table...',
  disabled = false,
  minHeightPx = 128,
  ariaLabel = 'Rich text editor',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>('');
  const [fontSize, setFontSize] = useState<string>('14px');
  const [tableMenuOpen, setTableMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tableRows, setTableRows] = useState(2);
  const [tableCols, setTableCols] = useState(2);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current) {
      const normalized = normalizeInitialHtml(value);
      if (el.innerHTML !== normalized) {
        el.innerHTML = normalized;
      }
      lastEmittedRef.current = value;
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = el.innerHTML;
    const plain = (el.textContent ?? '').trim();
    const hasTable = /<table\b/i.test(raw);
    const cleaned = !plain && !hasTable ? '' : sanitizeRichHtml(raw);
    lastEmittedRef.current = cleaned;
    onChange(cleaned);
  };

  const exec = (command: string, arg?: string) => {
    if (disabled) return;
    editorRef.current?.focus();
    try {
      document.execCommand(command, false, arg);
    } catch {
      // ignore unsupported command in headless contexts
    }
    emitChange();
  };

  const applyFontSizePx = (px: string) => {
    setFontSize(px);
    if (disabled) return;
    editorRef.current?.focus();
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        document.execCommand('fontSize', false, '3');
        const fonts = editorRef.current?.querySelectorAll('font[size="3"]');
        fonts?.forEach((f) => {
          const span = document.createElement('span');
          span.style.fontSize = px;
          while (f.firstChild) span.appendChild(f.firstChild);
          f.parentNode?.replaceChild(span, f);
        });
      }
    } catch {
      // ignore selection error
    }
    emitChange();
  };

  const insertTable = () => {
    if (disabled) return;
    const r = Math.max(1, Math.min(8, tableRows));
    const c = Math.max(1, Math.min(6, tableCols));
    let html = '<table style="border-collapse:collapse;width:100%;margin:6px 0;"><tbody>';
    for (let i = 0; i < r; i++) {
      html += '<tr>';
      for (let j = 0; j < c; j++) {
        const tag = i === 0 ? 'th' : 'td';
        html += `<${tag} style="border:1px solid #94a3b8;padding:4px 8px;text-align:left;">${i === 0 ? `Header ${j + 1}` : '&nbsp;'}</${tag}>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table><p><br /></p>';
    exec('insertHTML', html);
    setTableMenuOpen(false);
  };

  const btnClass =
    'p-1.5 rounded hover:bg-slate-200/70 text-slate-700 disabled:opacity-40 transition-colors';

  return (
    <div
      className={`rounded-xl border transition-colors ${
        focused ? 'border-blue-500 ring-2 ring-blue-500/15' : 'border-slate-200'
      } ${disabled ? 'bg-slate-50 opacity-80' : 'bg-white'}`}
    >
      {/* Toolbar matching Reportify Pro */}
      <div className="flex flex-wrap items-center gap-0.5 px-2.5 py-1.5 border-b border-slate-200 bg-slate-50/70 rounded-t-xl relative">
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('undo')} className={btnClass} title="Undo">
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('redo')} className={btnClass} title="Redo">
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" />

        <select
          aria-label="Font size"
          disabled={disabled}
          value={fontSize}
          onChange={(e) => applyFontSizePx(e.target.value)}
          className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white text-slate-700 mr-1"
        >
          {FONT_SIZES.map((sz) => (
            <option key={sz} value={sz}>
              {sz}
            </option>
          ))}
        </select>

        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')} className={btnClass} title="Bold">
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')} className={btnClass} title="Italic">
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('underline')} className={btnClass} title="Underline">
          <Underline className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" />

        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyLeft')} className={btnClass} title="Align Left">
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyCenter')} className={btnClass} title="Align Center">
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyRight')} className={btnClass} title="Align Right">
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('justifyFull')} className={btnClass} title="Justify">
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" />

        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')} className={btnClass} title="Bullet List">
          <List className="w-3.5 h-3.5" />
        </button>
        <button type="button" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertOrderedList')} className={btnClass} title="Numbered List">
          <ListOrdered className="w-3.5 h-3.5" />
        </button>

        <span className="h-4 w-px bg-slate-200 mx-1" />

        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setTableMenuOpen((o) => !o);
              setMoreOpen(false);
            }}
            className={btnClass}
            title="Insert Table"
          >
            <Table2 className="w-3.5 h-3.5" />
          </button>
          {tableMenuOpen && (
            <div className="absolute left-0 top-8 z-30 w-48 rounded-lg border border-slate-200 bg-white shadow-lg p-3 space-y-2">
              <div className="text-[11px] font-bold text-slate-700">Insert Table</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="text-[10px] text-slate-500">
                  Rows
                  <select
                    value={tableRows}
                    onChange={(e) => setTableRows(Number(e.target.value))}
                    className="mt-0.5 w-full px-1.5 py-1 border border-slate-200 rounded bg-white text-xs"
                  >
                    {[2, 3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] text-slate-500">
                  Columns
                  <select
                    value={tableCols}
                    onChange={(e) => setTableCols(Number(e.target.value))}
                    className="mt-0.5 w-full px-1.5 py-1 border border-slate-200 rounded bg-white text-xs"
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={insertTable}
                className="w-full py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Insert {tableRows}×{tableCols}
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setMoreOpen((o) => !o);
              setTableMenuOpen(false);
            }}
            className={btnClass}
            title="More options"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          {moreOpen && (
            <div className="absolute right-0 top-8 z-30 w-44 rounded-lg border border-slate-200 bg-white shadow-lg p-1.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  exec('removeFormat');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-slate-100 text-xs text-slate-700"
              >
                <RemoveFormatting className="w-3.5 h-3.5" />
                Clear formatting
              </button>
              <button
                type="button"
                onClick={() => {
                  exec('insertHorizontalRule');
                  setMoreOpen(false);
                }}
                className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-100 text-xs text-slate-700"
              >
                Insert divider line
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Editable surface */}
      <div className="relative">
        {!value.trim() && !focused && (
          <div className="pointer-events-none absolute top-3 left-3.5 text-xs text-slate-400">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          aria-label={ariaLabel}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            emitChange();
          }}
          onInput={emitChange}
          onPaste={(e) => {
            if (disabled) return;
            const html = e.clipboardData?.getData('text/html');
            if (html) {
              e.preventDefault();
              exec('insertHTML', sanitizeRichHtml(html));
            }
          }}
          style={{ minHeight: `${minHeightPx}px`, fontSize }}
          className="px-3.5 py-2.5 text-slate-800 outline-none leading-relaxed overflow-y-auto max-h-[380px] [&_table]:border-collapse [&_table]:w-full [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1 [&_th]:bg-slate-50 [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
        />
      </div>

      <div className="px-3 py-1 border-t border-slate-100 bg-slate-50/40 rounded-b-xl flex items-center justify-between text-[10px] text-slate-400">
        <span>p</span>
        <span>Supports Bold, Lists &amp; Tables</span>
      </div>
    </div>
  );
}
