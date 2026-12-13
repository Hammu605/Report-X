import { useEffect } from 'react';
import { Columns3, RotateCcw, X } from 'lucide-react';

export interface ColumnOption {
  key: string;
  label: string;
  required?: boolean;
}

export interface CustomizeColumnsModalProps {
  title?: string;
  columns: ColumnOption[];
  visibleKeys: string[];
  defaultKeys: string[];
  onChange: (nextKeys: string[]) => void;
  onClose: () => void;
}

/**
 * Normalizes a list of column keys against known columns, preserving canonical
 * column order and ensuring all required columns remain visible.
 */
export function normalizeColumnKeys(columns: ColumnOption[], keys: string[]): string[] {
  const allowed = new Set(columns.map((c) => c.key));
  const selected = new Set(keys.filter((k) => allowed.has(k)));
  return columns
    .filter((c) => c.required || selected.has(c.key))
    .map((c) => c.key);
}

/**
 * Safely reads persisted column keys from localStorage, validating against
 * known column definitions and falling back to defaultKeys on error or empty.
 */
export function loadSavedColumnKeys(
  storageKey: string,
  columns: ColumnOption[],
  defaultKeys: string[],
): string[] {
  const fallback = normalizeColumnKeys(columns, defaultKeys);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
      return fallback;
    }
    const allowed = new Set(columns.map((c) => c.key));
    const valid = parsed.filter((k) => allowed.has(k));
    if (valid.length === 0) return fallback;
    return normalizeColumnKeys(columns, valid);
  } catch {
    return fallback;
  }
}

/** Persists selected column keys safely to localStorage. */
export function saveColumnKeys(storageKey: string, keys: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(keys));
  } catch {
    // ignore storage quota / privacy mode failures
  }
}

export default function CustomizeColumnsModal({
  title = 'Customize Columns',
  columns,
  visibleKeys,
  defaultKeys,
  onChange,
  onClose,
}: CustomizeColumnsModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const visibleSet = new Set(visibleKeys);

  const handleToggle = (col: ColumnOption) => {
    if (col.required) return;
    const next = new Set(visibleSet);
    if (next.has(col.key)) {
      next.delete(col.key);
    } else {
      next.add(col.key);
    }
    onChange(normalizeColumnKeys(columns, Array.from(next)));
  };

  const handleReset = () => {
    onChange(normalizeColumnKeys(columns, defaultKeys));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-columns-title"
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Columns3 className="w-4 h-4 text-blue-600" />
            <div>
              <h3 id="customize-columns-title" className="font-bold text-slate-900 text-sm">
                {title}
              </h3>
              <p className="text-[11px] text-slate-500">Show or hide table columns</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
          {columns.map((col) => {
            const checked = col.required ? true : visibleSet.has(col.key);
            return (
              <label
                key={col.key}
                className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg text-xs ${
                  col.required
                    ? 'text-slate-500 cursor-not-allowed'
                    : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={Boolean(col.required)}
                    onChange={() => handleToggle(col)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:opacity-60"
                  />
                  {col.label}
                </span>
                {col.required && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                    Required
                  </span>
                )}
              </label>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset to Default
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
