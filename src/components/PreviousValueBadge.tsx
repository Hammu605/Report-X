import React, { useEffect, useRef, useState } from 'react';
import { History, ChevronDown, CornerDownLeft } from 'lucide-react';
import type { PreviousParamValue } from '../shared/types';

interface PreviousValueBadgeProps {
  history?: PreviousParamValue[];
  locked?: boolean;
  isDerived?: boolean;
  onUseValue?: (value: string) => void;
}

function formatShortPrevDate(iso?: string): string {
  if (!iso) return 'Prev';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Sleek dark pill + expandable popover displaying a patient's previous-visit
 * or previous-year result for the same parameter while filling reports.
 */
export const PreviousValueBadge: React.FC<PreviousValueBadgeProps> = ({
  history,
  locked = false,
  isDerived = false,
  onUseValue,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  if (!history || history.length === 0) return null;

  const latest = history[0];
  const dateLabel = formatShortPrevDate(latest.reportedAt || latest.visitDate);
  const canFill = Boolean(!locked && !isDerived && onUseValue);

  return (
    <div ref={rootRef} className="relative mt-1 inline-flex items-center flex-wrap gap-1">
      <div className="inline-flex items-center rounded-md bg-slate-900 text-white text-[11px] shadow-sm border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 hover:bg-slate-800 transition-colors"
          title={`Previous value from ${dateLabel} (Invoice #${latest.invoiceNo}). Click for history.`}
        >
          <History className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="text-slate-300 font-normal">Prev ({dateLabel}):</span>
          <span className="font-bold text-white">
            {latest.value}
            {latest.unit ? <span className="text-slate-300 font-normal ml-0.5">{latest.unit}</span> : null}
          </span>
          {latest.flag !== 'normal' && (
            <span
              className={`px-1 rounded text-[9px] font-bold uppercase ${
                latest.flag === 'high' ? 'bg-rose-500/25 text-rose-300' : 'bg-sky-500/25 text-sky-300'
              }`}
            >
              {latest.flag}
            </span>
          )}
          {history.length > 1 && <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />}
        </button>

        {canFill && (
          <button
            type="button"
            onClick={() => onUseValue?.(latest.value)}
            className="px-1.5 py-0.5 bg-slate-800 hover:bg-blue-600 text-blue-300 hover:text-white border-l border-slate-700 font-semibold transition-colors inline-flex items-center gap-0.5"
            title={`Copy ${latest.value} into current result`}
          >
            <CornerDownLeft className="w-2.5 h-2.5" />
            Fill
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-40 w-72 rounded-xl bg-slate-900 text-white border border-slate-700 shadow-2xl p-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-700/80 pb-1.5 mb-1.5">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-amber-400" />
              Previous Reports ({history.length})
            </span>
            <span className="text-[10px] text-slate-400">{latest.parameterName}</span>
          </div>
          <div className="space-y-1 max-h-44 overflow-y-auto">
            {history.map((item, idx) => {
              const dLabel = formatShortPrevDate(item.reportedAt || item.visitDate);
              return (
                <div
                  key={`${item.visitId}-${idx}`}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-200">
                      {dLabel} <span className="text-slate-400">• #{item.invoiceNo}</span>
                    </div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5 mt-0.5">
                      <span>{item.value}</span>
                      {item.unit && <span className="text-[11px] font-normal text-slate-300">{item.unit}</span>}
                      {item.flag !== 'normal' && (
                        <span
                          className={`px-1 rounded text-[9px] uppercase ${
                            item.flag === 'high' ? 'bg-rose-500/30 text-rose-200' : 'bg-sky-500/30 text-sky-200'
                          }`}
                        >
                          {item.flag}
                        </span>
                      )}
                    </div>
                  </div>
                  {canFill && (
                    <button
                      type="button"
                      onClick={() => {
                        onUseValue?.(item.value);
                        setOpen(false);
                      }}
                      className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-semibold shrink-0"
                    >
                      Use
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
