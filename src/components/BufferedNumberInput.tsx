import { useEffect, useState } from 'react';

export interface BufferedNumberInputProps {
  value: number | string | null | undefined;
  onValueChange: (next: number | null, raw: string) => void;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  min?: number;
  max?: number;
  required?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  name?: string;
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
  showRequiredHint?: boolean;
}

/**
 * Evaluates validation state for a string-buffered numeric field.
 * Exported so unit tests can assert empty/red-required & out-of-range logic directly.
 */
export function validateBufferedNumberText(
  raw: string,
  opts: { required?: boolean; min?: number; max?: number; allowDecimal?: boolean; allowNegative?: boolean },
): { valid: boolean; parsed: number | null; error: string | null } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return opts.required
      ? { valid: false, parsed: null, error: 'Required' }
      : { valid: true, parsed: null, error: null };
  }
  if (trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return { valid: false, parsed: null, error: 'Enter a valid number' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { valid: false, parsed: null, error: 'Enter a valid number' };
  }
  if (opts.min !== undefined && num < opts.min) {
    return { valid: false, parsed: num, error: `Min ${opts.min}` };
  }
  if (opts.max !== undefined && num > opts.max) {
    return { valid: false, parsed: num, error: `Max ${opts.max}` };
  }
  return { valid: true, parsed: num, error: null };
}

/**
 * Reusable string-buffered numeric input that ALWAYS lets users delete the last digit
 * completely to empty (`""`) without mid-keystroke clamping or `|| 0` trapping.
 * When `required` and empty (or out of `[min, max]`), highlights cleanly in red.
 */
export default function BufferedNumberInput({
  value,
  onValueChange,
  allowDecimal = true,
  allowNegative = false,
  min,
  max,
  required = false,
  placeholder,
  className = '',
  id,
  name,
  ariaLabel,
  title,
  disabled = false,
  showRequiredHint = true,
}: BufferedNumberInputProps) {
  const externalText = value === null || value === undefined ? '' : String(value);
  const [text, setText] = useState(externalText);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(externalText);
    }
  }, [externalText, focused]);

  const check = validateBufferedNumberText(text, {
    required,
    min,
    max,
    allowDecimal,
    allowNegative,
  });

  const filterRaw = (raw: string): string => {
    let out = raw;
    const allowed = allowDecimal
      ? allowNegative
        ? /[^0-9.\-]/g
        : /[^0-9.]/g
      : allowNegative
        ? /[^0-9\-]/g
        : /[^0-9]/g;
    out = out.replace(allowed, '');
    if (allowNegative) {
      const hasLeadingMinus = out.startsWith('-');
      out = out.replace(/-/g, '');
      if (hasLeadingMinus) out = `-${out}`;
    }
    if (allowDecimal) {
      const firstDot = out.indexOf('.');
      if (firstDot >= 0) {
        out = `${out.slice(0, firstDot + 1)}${out.slice(firstDot + 1).replace(/\./g, '')}`;
      }
    }
    return out;
  };

  const invalidRing = !check.valid
    ? 'border-rose-500 bg-rose-50/40 text-rose-900 focus:border-rose-500 focus:ring-rose-500/25 ring-1 ring-rose-500/30'
    : '';

  return (
    <span className="inline-block w-full">
      <input
        id={id}
        name={name}
        type="text"
        inputMode={allowDecimal ? 'decimal' : 'numeric'}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={!check.valid || undefined}
        title={check.error || title}
        value={text}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          const nextRaw = filterRaw(e.target.value);
          setText(nextRaw);
          if (nextRaw.trim() === '') {
            onValueChange(null, '');
            return;
          }
          const nextCheck = validateBufferedNumberText(nextRaw, {
            required,
            min,
            max,
            allowDecimal,
            allowNegative,
          });
          if (nextCheck.valid && nextCheck.parsed !== null) {
            onValueChange(nextCheck.parsed, nextRaw);
          } else {
            onValueChange(null, nextRaw);
          }
        }}
        onBlur={() => {
          setFocused(false);
          if (text.trim() === '') {
            if (!required) {
              setText('');
              onValueChange(null, '');
            }
            return;
          }
          const num = Number(text);
          if (Number.isFinite(num)) {
            let committed = num;
            if (min !== undefined && committed < min) committed = min;
            if (max !== undefined && committed > max) committed = max;
            const formatted = String(committed);
            setText(formatted);
            onValueChange(committed, formatted);
          }
        }}
        className={`${className} ${invalidRing}`.trim()}
      />
      {showRequiredHint && !check.valid && check.error && (
        <span className="block text-[10px] font-semibold text-rose-600 mt-0.5 leading-tight">
          {check.error}
        </span>
      )}
    </span>
  );
}
