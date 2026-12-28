import { useEffect, useState } from 'react';

interface NumericMmInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  ariaLabel?: string;
  suffix?: string;
}

/**
 * String-buffered numeric input so users can freely backspace, clear, and type
 * multi-digit mm values (e.g. 0, 12, 35) without fighting mid-keystroke clamping.
 */
export default function NumericMmInput({
  label,
  value,
  min,
  max,
  onCommit,
  ariaLabel,
  suffix,
}: NumericMmInputProps) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(String(value));
    }
  }, [value, focused]);

  const commitValue = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setText(String(value));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setText(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)));
    setText(String(clamped));
    onCommit(clamped);
  };

  return (
    <div>
      <label className="block text-[11px] font-medium text-slate-600 mb-1">
        {label}
        {suffix ? <span className="ml-1 text-slate-400 font-normal">({suffix})</span> : null}
      </label>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel || label}
        value={text}
        onFocus={() => setFocused(true)}
        onChange={(e) => {
          const digits = e.target.value.replace(/[^0-9]/g, '');
          setText(digits);
          const n = Number(digits);
          if (digits !== '' && Number.isFinite(n) && n >= min && n <= max) {
            onCommit(Math.round(n));
          }
        }}
        onBlur={() => {
          setFocused(false);
          commitValue(text);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />
      <div className="text-[10px] text-slate-400 mt-0.5">{min}–{max} mm</div>
    </div>
  );
}
