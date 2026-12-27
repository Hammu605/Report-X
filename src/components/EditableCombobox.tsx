import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface EditableComboboxOption {
  value: string;
  label?: string;
}

export interface EditableComboboxProps {
  value: string;
  onChange: (value: string) => void;
  options: Array<string | EditableComboboxOption>;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  dataResultInput?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  id?: string;
}

interface NormalizedOption {
  value: string;
  label: string;
}

/**
 * Typeable dropdown combobox that allows both picking from preset options
 * and freely typing any custom value.
 */
export const EditableCombobox: React.FC<EditableComboboxProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Select or type...',
  disabled = false,
  className = '',
  inputClassName = '',
  ariaLabel,
  dataResultInput,
  onKeyDown,
  id,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(true);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const normalizedOptions = useMemo<NormalizedOption[]>(() => {
    const seen = new Set<string>();
    const list: NormalizedOption[] = [];
    for (const opt of options) {
      const val = typeof opt === 'string' ? opt : opt.value;
      const lbl = typeof opt === 'string' ? (opt === '' ? 'None' : opt) : (opt.label ?? (opt.value === '' ? 'None' : opt.value));
      if (seen.has(val)) continue;
      seen.add(val);
      list.push({ value: val, label: lbl });
    }
    return list;
  }, [options]);

  const filteredOptions = useMemo<NormalizedOption[]>(() => {
    if (showAllOptions) return normalizedOptions;
    const q = value.trim().toLowerCase();
    if (!q) return normalizedOptions;
    const matches = normalizedOptions.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
    return matches;
  }, [normalizedOptions, showAllOptions, value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectOption = (opt: NormalizedOption) => {
    onChange(opt.value);
    setOpen(false);
    setHighlightedIndex(-1);
    setShowAllOptions(true);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setShowAllOptions(true);
        setHighlightedIndex(0);
      } else if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setShowAllOptions(true);
        setHighlightedIndex(Math.max(0, filteredOptions.length - 1));
      } else if (filteredOptions.length > 0) {
        setHighlightedIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Enter') {
      if (open && highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        e.preventDefault();
        selectOption(filteredOptions[highlightedIndex]);
        return;
      }
      setOpen(false);
      setHighlightedIndex(-1);
      onKeyDown?.(e);
      return;
    }

    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setHighlightedIndex(-1);
        return;
      }
    }

    onKeyDown?.(e);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          disabled={disabled}
          value={value}
          placeholder={placeholder}
          data-result-input={dataResultInput}
          onFocus={() => {
            if (disabled) return;
            setShowAllOptions(true);
            setOpen(true);
            setHighlightedIndex(-1);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setShowAllOptions(false);
            setOpen(true);
            setHighlightedIndex(-1);
          }}
          onKeyDown={handleInputKeyDown}
          className={`w-full pr-7 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500 ${
            inputClassName || 'px-3 py-2'
          }`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={ariaLabel ? `Toggle ${ariaLabel} options` : 'Toggle options'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (disabled) return;
            setShowAllOptions(true);
            setHighlightedIndex(-1);
            setOpen((prev) => {
              const next = !prev;
              if (next) inputRef.current?.focus();
              return next;
            });
          }}
          className="absolute right-1.5 p-1 text-slate-400 hover:text-slate-700 disabled:opacity-40"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute z-40 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg py-1 text-sm"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt, idx) => {
              const isSelected = value === opt.value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => selectOption(opt)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors ${
                    isHighlighted
                      ? 'bg-blue-50 text-blue-700'
                      : isSelected
                      ? 'bg-slate-50 text-slate-900 font-medium'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>
              );
            })
          ) : (
            <div className="px-3 py-2 text-xs text-slate-500">
              Custom value: <span className="font-semibold text-slate-800">{value || '(empty)'}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
