import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronDown, History, X } from 'lucide-react';

export interface ComboboxExtraOption {
  label: string;
  value: string;
  subLabel?: string;
}

interface RecentComboboxInputProps {
  value: string;
  onChange: (next: string) => void;
  recentItems: string[];
  extraOptions?: ComboboxExtraOption[];
  defaultOption?: { label: string; value: string };
  onSelectExtra?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  recentHeading?: string;
  extraHeading?: string;
}

type FlatItem =
  | { kind: 'default'; label: string; value: string }
  | { kind: 'extra'; label: string; value: string; subLabel?: string }
  | { kind: 'recent'; label: string; value: string };

/**
 * Accessible typeable input paired with a dropdown showing default, saved options, and Max-10 recent FIFO history.
 */
export default function RecentComboboxInput({
  value,
  onChange,
  recentItems,
  extraOptions = [],
  defaultOption,
  onSelectExtra,
  placeholder,
  disabled = false,
  size = 'md',
  recentHeading = 'Recent (Last 10)',
  extraHeading = 'Saved Referers',
}: RecentComboboxInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const queryText = value.trim().toLowerCase();

  const filteredExtra = useMemo(() => {
    if (!queryText || (defaultOption && queryText === defaultOption.label.toLowerCase())) return extraOptions;
    return extraOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(queryText) ||
        (opt.subLabel ?? '').toLowerCase().includes(queryText),
    );
  }, [extraOptions, queryText, defaultOption]);

  const extraNamesLower = useMemo(
    () => new Set(extraOptions.map((o) => o.label.trim().toLowerCase())),
    [extraOptions],
  );

  const filteredRecent = useMemo(() => {
    const deduped = recentItems.filter((item) => !extraNamesLower.has(item.trim().toLowerCase()));
    if (!queryText || (defaultOption && queryText === defaultOption.label.toLowerCase())) return deduped;
    return deduped.filter((item) => item.toLowerCase().includes(queryText));
  }, [recentItems, extraNamesLower, queryText, defaultOption]);

  const flatItems = useMemo<FlatItem[]>(() => {
    const arr: FlatItem[] = [];
    if (defaultOption) {
      arr.push({ kind: 'default', label: defaultOption.label, value: defaultOption.value });
    }
    for (const o of filteredExtra) {
      arr.push({ kind: 'extra', label: o.label, value: o.value, subLabel: o.subLabel });
    }
    for (const r of filteredRecent) {
      arr.push({ kind: 'recent', label: r, value: r });
    }
    return arr;
  }, [defaultOption, filteredExtra, filteredRecent]);

  const selectItem = (item: FlatItem) => {
    if (item.kind === 'extra' && onSelectExtra) {
      onSelectExtra(item.value);
    } else {
      onChange(item.value);
    }
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((idx) => (flatItems.length === 0 ? -1 : (idx + 1) % flatItems.length));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIndex((idx) =>
        flatItems.length === 0 ? -1 : idx <= 0 ? flatItems.length - 1 : idx - 1,
      );
      return;
    }
    if (e.key === 'Enter' && open && activeIndex >= 0 && activeIndex < flatItems.length) {
      e.preventDefault();
      selectItem(flatItems[activeIndex]);
    }
  };

  const sizeClasses = size === 'sm' ? 'py-1.5 text-xs' : 'py-2 text-sm';
  let cursor = 0;

  return (
    <div ref={rootRef} className="relative">
      <div className="relative flex items-center">
        <input
          type="text"
          role="combobox"
          aria-expanded={open && !disabled}
          aria-controls={listboxId}
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            onChange(e.target.value);
            setActiveIndex(-1);
            if (!open) setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full pr-12 px-3 ${sizeClasses} border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500`}
        />
        <div className="absolute right-1.5 flex items-center gap-0.5">
          {value && !disabled && (
            <button
              type="button"
              tabIndex={-1}
              title="Clear"
              onClick={() => {
                onChange('');
                setActiveIndex(-1);
                setOpen(true);
              }}
              className="p-1 text-slate-400 hover:text-slate-600 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => setOpen((prev) => !prev)}
            title="Show suggestions"
            className="p-1 text-slate-400 hover:text-slate-600 rounded disabled:opacity-40"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1 text-xs"
        >
          {defaultOption && (() => {
            const idx = cursor++;
            return (
              <button
                type="button"
                role="option"
                aria-selected={activeIndex === idx}
                onClick={() => selectItem({ kind: 'default', label: defaultOption.label, value: defaultOption.value })}
                className={`w-full text-left px-3 py-2 flex items-center justify-between text-slate-800 font-semibold border-b border-slate-100 ${
                  activeIndex === idx ? 'bg-blue-50' : 'hover:bg-blue-50'
                }`}
              >
                <span>{defaultOption.label}</span>
                <span className="text-[10px] font-normal text-slate-400">Default</span>
              </button>
            );
          })()}

          {filteredExtra.length > 0 && (
            <div className="pt-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {extraHeading}
              </div>
              {filteredExtra.map((opt) => {
                const idx = cursor++;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    onClick={() =>
                      selectItem({ kind: 'extra', label: opt.label, value: opt.value, subLabel: opt.subLabel })
                    }
                    className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-slate-700 ${
                      activeIndex === idx ? 'bg-blue-50' : 'hover:bg-blue-50'
                    }`}
                  >
                    <span className="truncate font-medium">{opt.label}</span>
                    {opt.subLabel && <span className="text-[11px] text-slate-400 shrink-0">{opt.subLabel}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {filteredRecent.length > 0 && (
            <div className="pt-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <History className="w-3 h-3" /> {recentHeading}
              </div>
              {filteredRecent.map((item) => {
                const idx = cursor++;
                return (
                  <button
                    key={item}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === idx}
                    onClick={() => selectItem({ kind: 'recent', label: item, value: item })}
                    className={`w-full text-left px-3 py-1.5 text-slate-700 truncate ${
                      activeIndex === idx ? 'bg-blue-50' : 'hover:bg-blue-50'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          )}

          {!defaultOption && filteredExtra.length === 0 && filteredRecent.length === 0 && (
            <div className="px-3 py-2 text-slate-400">Type any value — it saves automatically to your last 10 list.</div>
          )}
        </div>
      )}
    </div>
  );
}
