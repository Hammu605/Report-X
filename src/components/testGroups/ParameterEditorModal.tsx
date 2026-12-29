import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronUp,
  FileText,
  FlaskConical,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { daysToDisplayAgeUnit, displayAgeUnitToDays } from '../../lib/ageRangeUnits';
import { evaluateFormulaPreview } from '../../shared/calculations';
import type { AgeUnit, ParameterInputType, RangeGender } from '../../shared/types';
import BufferedNumberInput from '../BufferedNumberInput';
import RichTextEditor from '../RichTextEditor';

export interface StudioRange {
  id?: string;
  gender: RangeGender;
  minVal: string;
  minUnit: AgeUnit;
  maxVal: string;
  maxUnit: AgeUnit;
  low: string;
  high: string;
  displayText: string;
}

export interface StudioParameter {
  id?: string;
  code: string;
  sectionHeading: string;
  name: string;
  unit: string;
  inputType: ParameterInputType;
  optionsText: string;
  formula: string;
  formulaDecimals: number | null;
  isSectionLabel: boolean;
  interpretationHtml: string;
  method: string;
  ranges: StudioRange[];
}

export function makeDefaultStudioRange(): StudioRange {
  return {
    gender: 'Any',
    minVal: '0',
    minUnit: 'Years',
    maxVal: '99',
    maxUnit: 'Years',
    low: '',
    high: '',
    displayText: '',
  };
}

export function slugifyParamCode(raw: string, fallbackIndex = 1): string {
  const clean = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 18);
  return clean || `P${fallbackIndex}`;
}

/**
 * Parses common normal value strings like "70-110", "12.0 - 16.5", "< 200", "<=150", ">= 5", "> 10"
 * into numeric low/high bounds so abnormal flags work automatically.
 */
export function parseRangeTextBounds(text: string): { low?: string; high?: string } {
  const t = text.trim().replace(/[–—]/g, '-');
  if (!t) return {};
  const between = t.match(/^(-?\d+(?:\.\d+)?)\s*(?:-|to)\s*(-?\d+(?:\.\d+)?)$/i);
  if (between) return { low: between[1], high: between[2] };
  const lt = t.match(/^<=?\s*(-?\d+(?:\.\d+)?)$/);
  if (lt) return { low: '', high: lt[1] };
  const gt = t.match(/^>=?\s*(-?\d+(?:\.\d+)?)$/);
  if (gt) return { low: gt[1], high: '' };
  return {};
}

interface ParameterEditorModalProps {
  open: boolean;
  initial: StudioParameter | null;
  siblingParams: StudioParameter[];
  nextIndex: number;
  onClose: () => void;
  onSave: (param: StudioParameter) => void;
}

const FORMULA_OPERATORS = ['+', '-', '*', '/', '(', ')'] as const;

export function extractFormulaIdentifiers(formula: string): string[] {
  const matches = formula.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  return Array.from(new Set(matches));
}

export default function ParameterEditorModal({
  open,
  initial,
  siblingParams,
  nextIndex,
  onClose,
  onSave,
}: ParameterEditorModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [unit, setUnit] = useState('');
  const [sectionHeading, setSectionHeading] = useState('');
  const [isSectionLabel, setIsSectionLabel] = useState(false);
  const [inputType, setInputType] = useState<ParameterInputType>('numeric');
  const [optionsText, setOptionsText] = useState('');
  const [ranges, setRanges] = useState<StudioRange[]>([makeDefaultStudioRange()]);
  const [method, setMethod] = useState('');
  const [interpOpen, setInterpOpen] = useState(false);
  const [interpretationHtml, setInterpretationHtml] = useState('');
  const [formulaEnabled, setFormulaEnabled] = useState(false);
  const [formula, setFormula] = useState('');
  const [formulaDecimals, setFormulaDecimals] = useState<number | null>(1);
  const [paramSearch, setParamSearch] = useState('');
  const [showTestFormula, setShowTestFormula] = useState(false);
  const [testInputs, setTestInputs] = useState<Record<string, string>>({});
  const [showManualBounds, setShowManualBounds] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitAttempted(false);
    setShowTestFormula(false);
    setTestInputs({});
    setParamSearch('');
    if (initial) {
      setName(initial.name);
      setCode(initial.code);
      setCodeTouched(true);
      setUnit(initial.unit);
      setSectionHeading(initial.sectionHeading);
      setIsSectionLabel(Boolean(initial.isSectionLabel));
      setInputType(initial.inputType);
      setOptionsText(initial.optionsText);
      setRanges(initial.ranges.length > 0 ? initial.ranges.map((r) => ({ ...r })) : [makeDefaultStudioRange()]);
      setMethod(initial.method);
      setInterpretationHtml(initial.interpretationHtml || '');
      setInterpOpen(Boolean(initial.interpretationHtml?.trim()));
      const hasFormula = Boolean(initial.formula?.trim());
      setFormulaEnabled(hasFormula);
      setFormula(initial.formula || '');
      setFormulaDecimals(
        initial.formulaDecimals === 0 ||
          initial.formulaDecimals === 1 ||
          initial.formulaDecimals === 2 ||
          initial.formulaDecimals === 3
          ? initial.formulaDecimals
          : null,
      );
      setShowManualBounds(
        initial.ranges.some((r) => (r.low !== '' || r.high !== '') && r.displayText.trim() !== `${r.low} - ${r.high}`),
      );
    } else {
      setName('');
      setCode(`P${nextIndex}`);
      setCodeTouched(false);
      setUnit('');
      setSectionHeading('');
      setIsSectionLabel(false);
      setInputType('numeric');
      setOptionsText('');
      setRanges([makeDefaultStudioRange()]);
      setMethod('');
      setInterpretationHtml('');
      setInterpOpen(false);
      setFormulaEnabled(false);
      setFormula('');
      setFormulaDecimals(1);
      setShowManualBounds(false);
    }
  }, [open, initial, nextIndex]);

  const availableSiblings = useMemo(
    () =>
      siblingParams.filter(
        (s) => !s.isSectionLabel && s.code.trim() && s.code.trim().toUpperCase() !== code.trim().toUpperCase(),
      ),
    [siblingParams, code],
  );

  const filteredSiblings = useMemo(() => {
    const q = paramSearch.trim().toLowerCase();
    if (!q) return availableSiblings;
    return availableSiblings.filter(
      (s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q),
    );
  }, [availableSiblings, paramSearch]);

  const formulaVars = useMemo(() => extractFormulaIdentifiers(formula), [formula]);
  const formulaTestOutput = useMemo(() => {
    if (!showTestFormula || !formula.trim()) return null;
    return evaluateFormulaPreview(formula, testInputs, formulaDecimals);
  }, [showTestFormula, formula, testInputs, formulaDecimals]);

  if (!open) return null;

  const insertToken = (token: string) => {
    setFormula((prev) => {
      const spacer = prev && !prev.endsWith(' ') && !prev.endsWith('(') && token !== ')' ? ' ' : '';
      return `${prev}${spacer}${token}`;
    });
  };

  const handleSave = () => {
    setSubmitAttempted(true);
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Parameter Name is required.');
      return;
    }
    const cleanCode = (code.trim() || slugifyParamCode(cleanName, nextIndex)).toUpperCase();
    const dup = siblingParams.some(
      (s) => s !== initial && s.id !== initial?.id && s.code.trim().toUpperCase() === cleanCode,
    );
    if (dup) {
      setError(`Duplicate parameter code "${cleanCode}". Please use a unique code.`);
      return;
    }

    if (!isSectionLabel) {
      for (const r of ranges) {
        const minNum = r.minVal.trim() === '' ? Number.NaN : Number(r.minVal);
        const maxNum = r.maxVal.trim() === '' ? Number.NaN : Number(r.maxVal);
        if (!Number.isFinite(minNum) || minNum < 0) {
          setError('Every reference range requires a valid Min Age.');
          return;
        }
        if (!Number.isFinite(maxNum) || maxNum < 0) {
          setError('Every reference range requires a valid Max Age.');
          return;
        }
        const minDays = displayAgeUnitToDays(minNum, r.minUnit);
        const maxDays = displayAgeUnitToDays(maxNum, r.maxUnit);
        if (minDays > maxDays) {
          setError('Min Age cannot exceed Max Age in a reference range.');
          return;
        }
        if (r.low.trim() !== '' && r.high.trim() !== '') {
          const lo = Number(r.low);
          const hi = Number(r.high);
          if (Number.isFinite(lo) && Number.isFinite(hi) && lo > hi) {
            setError(`Low bound (${lo}) cannot exceed High bound (${hi}).`);
            return;
          }
        }
      }
    }

    onSave({
      id: initial?.id,
      code: cleanCode,
      sectionHeading: sectionHeading.trim(),
      name: cleanName,
      unit: isSectionLabel ? '' : unit.trim(),
      inputType: isSectionLabel ? 'text' : inputType,
      optionsText: isSectionLabel ? '' : optionsText.trim(),
      formula: isSectionLabel || !formulaEnabled ? '' : formula.trim(),
      formulaDecimals: isSectionLabel || !formulaEnabled ? null : formulaDecimals,
      isSectionLabel,
      interpretationHtml: interpretationHtml.trim(),
      method: isSectionLabel ? '' : method.trim(),
      ranges: isSectionLabel ? [] : ranges,
    });
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-3xl max-h-[92vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-lg">
            {initial ? 'Edit parameter' : 'Add parameter'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Name + Unit + Code */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
            <div className="sm:col-span-6">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Name *
              </label>
              <input
                value={name}
                autoFocus
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  if (!codeTouched && !initial) {
                    setCode(val.trim() ? slugifyParamCode(val, nextIndex) : `P${nextIndex}`);
                  }
                }}
                placeholder="e.g. Haemoglobin"
                className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                  submitAttempted && !name.trim()
                    ? 'border-rose-500 bg-rose-50/40 ring-1 ring-rose-500/30'
                    : 'border-slate-200'
                }`}
              />
            </div>

            {!isSectionLabel && (
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
                <input
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="e.g. mg/dL"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            )}

            <div className={isSectionLabel ? 'sm:col-span-6' : 'sm:col-span-3'}>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
              <input
                value={code}
                onChange={(e) => {
                  setCodeTouched(true);
                  setCode(e.target.value.toUpperCase().replace(/\s+/g, '_'));
                }}
                placeholder="e.g. HB"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          {/* Section Label toggle */}
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isSectionLabel}
              onChange={(e) => setIsSectionLabel(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-slate-700 font-medium">
              Use as a section label (no value)
            </span>
          </label>

          {!isSectionLabel && (
            <>
              {/* Result type segmented pill */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">Result type</label>
                <div className="inline-flex bg-slate-100 rounded-full p-1 gap-0.5">
                  {(
                    [
                      ['numeric', 'Numeric'],
                      ['select', 'Options'],
                      ['text', 'Text'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setInputType(val)}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        inputType === val
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {inputType === 'select' && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Dropdown Options (comma separated)
                    </label>
                    <input
                      value={optionsText}
                      onChange={(e) => setOptionsText(e.target.value)}
                      placeholder="Negative, Trace, +, ++, +++"
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Reference ranges */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Reference ranges</label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowManualBounds((s) => !s)}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      {showManualBounds ? 'Hide Low/High' : 'Manual Low/High'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRanges((prev) => [...prev, makeDefaultStudioRange()])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add range
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {ranges.map((r, rIdx) => (
                    <div
                      key={rIdx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Gender
                          </label>
                          <select
                            value={r.gender}
                            onChange={(e) =>
                              setRanges((prev) =>
                                prev.map((x, i) =>
                                  i === rIdx ? { ...x, gender: e.target.value as RangeGender } : x,
                                ),
                              )
                            }
                            className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                          >
                            <option value="Any">Any</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Min Age
                          </label>
                          <div className="flex gap-1">
                            <BufferedNumberInput
                              allowDecimal={false}
                              min={0}
                              required
                              value={r.minVal}
                              ariaLabel={`Min age range ${rIdx + 1}`}
                              onValueChange={(_n, raw) =>
                                setRanges((prev) =>
                                  prev.map((x, i) => (i === rIdx ? { ...x, minVal: raw } : x)),
                                )
                              }
                              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                              showRequiredHint={false}
                            />
                            <select
                              value={r.minUnit}
                              aria-label="Min age unit"
                              onChange={(e) =>
                                setRanges((prev) =>
                                  prev.map((x, i) =>
                                    i === rIdx ? { ...x, minUnit: e.target.value as AgeUnit } : x,
                                  ),
                                )
                              }
                              className="px-1.5 py-2 border border-slate-200 rounded-lg text-[11px] bg-white shrink-0"
                            >
                              <option value="Days">D</option>
                              <option value="Months">M</option>
                              <option value="Years">Y</option>
                            </select>
                          </div>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Max Age
                          </label>
                          <div className="flex gap-1">
                            <BufferedNumberInput
                              allowDecimal={false}
                              min={0}
                              required
                              value={r.maxVal}
                              ariaLabel={`Max age range ${rIdx + 1}`}
                              onValueChange={(_n, raw) =>
                                setRanges((prev) =>
                                  prev.map((x, i) => (i === rIdx ? { ...x, maxVal: raw } : x)),
                                )
                              }
                              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                              showRequiredHint={false}
                            />
                            <select
                              value={r.maxUnit}
                              aria-label="Max age unit"
                              onChange={(e) =>
                                setRanges((prev) =>
                                  prev.map((x, i) =>
                                    i === rIdx ? { ...x, maxUnit: e.target.value as AgeUnit } : x,
                                  ),
                                )
                              }
                              className="px-1.5 py-2 border border-slate-200 rounded-lg text-[11px] bg-white shrink-0"
                            >
                              <option value="Days">D</option>
                              <option value="Months">M</option>
                              <option value="Years">Y</option>
                            </select>
                          </div>
                        </div>

                        <div className="sm:col-span-4 flex items-end gap-1.5">
                          <div className="flex-1">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                              Normal Value / Range
                            </label>
                            <input
                              value={r.displayText}
                              onChange={(e) => {
                                const txt = e.target.value;
                                const parsed = parseRangeTextBounds(txt);
                                setRanges((prev) =>
                                  prev.map((x, i) =>
                                    i === rIdx
                                      ? {
                                          ...x,
                                          displayText: txt,
                                          ...(parsed.low !== undefined ? { low: parsed.low } : {}),
                                          ...(parsed.high !== undefined ? { high: parsed.high } : {}),
                                        }
                                      : x,
                                  ),
                                );
                              }}
                              placeholder="e.g. 70-110 or Negative"
                              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
                            />
                          </div>
                          {ranges.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRanges((prev) => prev.filter((_, i) => i !== rIdx))}
                              title="Remove range"
                              className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {showManualBounds && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-slate-200/70">
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">Flag Low (&lt;)</label>
                            <BufferedNumberInput
                              allowNegative
                              value={r.low}
                              onValueChange={(_n, raw) =>
                                setRanges((prev) =>
                                  prev.map((x, i) => (i === rIdx ? { ...x, low: raw } : x)),
                                )
                              }
                              placeholder="Optional"
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                              showRequiredHint={false}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">Flag High (&gt;)</label>
                            <BufferedNumberInput
                              allowNegative
                              value={r.high}
                              onValueChange={(_n, raw) =>
                                setRanges((prev) =>
                                  prev.map((x, i) => (i === rIdx ? { ...x, high: raw } : x)),
                                )
                              }
                              placeholder="Optional"
                              className="w-full px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                              showRequiredHint={false}
                            />
                          </div>
                          <div className="col-span-2 flex items-end">
                            <span className="text-[10px] text-slate-500">
                              Auto-parsed from range text (e.g. 70-110, &lt;200, &gt;=5).
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Remark (method / subtitle) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Remark</label>
                <input
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  placeholder="Optional, e.g. Method: Immunoturbidimetry"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Collapsible Interpretation with Word-Style RichTextEditor */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setInterpOpen((o) => !o)}
                  className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-50 flex items-center justify-between text-left"
                >
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <FileText className="w-4 h-4 text-slate-500" />
                    Interpretation
                    {interpretationHtml.trim() && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold">
                        Added
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-slate-500">
                    Optional
                    {interpOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {interpOpen && (
                  <div className="p-3 bg-white border-t border-slate-100">
                    <RichTextEditor
                      value={interpretationHtml}
                      onChange={setInterpretationHtml}
                      placeholder="Add clinical interpretation notes, grading criteria, or a reference table..."
                      minHeightPx={110}
                      ariaLabel="Parameter interpretation"
                    />
                  </div>
                )}
              </div>

              {/* Calculated value (formula) toggle card */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Calculator className="w-4 h-4 text-slate-500" />
                    Calculated value (formula)
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={formulaEnabled}
                    aria-label="Toggle calculated formula"
                    onClick={() => setFormulaEnabled((v) => !v)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      formulaEnabled ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        formulaEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {formulaEnabled && (
                  <div className="space-y-3 pt-1">
                    {/* Operator buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {FORMULA_OPERATORS.map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() => insertToken(op)}
                          className="w-9 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-sm font-bold text-slate-700"
                        >
                          {op}
                        </button>
                      ))}
                      <input
                        value={formula}
                        onChange={(e) => setFormula(e.target.value)}
                        placeholder="Formula expression, e.g. (HB / RBC) * 10"
                        className="flex-1 min-w-[200px] px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-mono bg-white"
                      />
                    </div>

                    {/* Search parameter chips */}
                    <div className="space-y-1.5">
                      <input
                        value={paramSearch}
                        onChange={(e) => setParamSearch(e.target.value)}
                        placeholder="Search parameter or type a custom value"
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs bg-white"
                      />
                      {filteredSiblings.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {filteredSiblings.map((sib) => (
                            <button
                              key={sib.code}
                              type="button"
                              onClick={() => insertToken(sib.code)}
                              className="px-2 py-1 rounded-md border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-medium text-blue-800"
                            >
                              <span className="font-mono font-bold">{sib.code}</span>
                              {sib.name ? ` — ${sib.name}` : ''}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Decimal Place + Test Formula */}
                    <div className="flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Decimal Place
                        </label>
                        <select
                          aria-label="Decimal Place"
                          value={formulaDecimals === null ? 'auto' : String(formulaDecimals)}
                          onChange={(e) => {
                            const v = e.target.value;
                            setFormulaDecimals(v === 'auto' ? null : Number(v));
                          }}
                          className="w-28 px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white font-mono"
                        >
                          <option value="1">.0</option>
                          <option value="2">.00</option>
                          <option value="3">.000</option>
                          <option value="auto">Auto</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowTestFormula((s) => !s)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                      >
                        <FlaskConical className="w-3.5 h-3.5 text-blue-600" />
                        Test Formula
                      </button>
                    </div>

                    {showTestFormula && (
                      <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/50 space-y-2">
                        <div className="text-[11px] font-semibold text-blue-900">
                          Live Formula Tester
                        </div>
                        {formulaVars.length > 0 ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {formulaVars.map((varName) => (
                              <div key={varName}>
                                <label className="block text-[10px] font-mono font-bold text-slate-600 mb-0.5">
                                  {varName}
                                </label>
                                <BufferedNumberInput
                                  allowNegative
                                  value={testInputs[varName] ?? ''}
                                  onValueChange={(_n, raw) =>
                                    setTestInputs((prev) => ({ ...prev, [varName]: raw }))
                                  }
                                  placeholder="Enter value"
                                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs bg-white"
                                  showRequiredHint={false}
                                />
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-600">
                            No variable codes detected in formula yet.
                          </div>
                        )}
                        <div className="text-xs font-semibold text-slate-800 pt-1">
                          Result:{' '}
                          <span className="font-mono text-blue-700">
                            {formulaTestOutput ?? '— (enter valid sample values)'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            Save parameter
          </button>
        </div>
      </div>
    </div>
  );
}

/** Converts persisted TestParameter ranges to editable StudioRange objects. */
export function fromDbRanges(
  ranges: Array<{
    id?: string;
    gender: RangeGender;
    ageMinDays: number;
    ageMaxDays: number;
    low?: number | null;
    high?: number | null;
    displayText: string;
  }>,
): StudioRange[] {
  return ranges.map((r) => {
    const minDisp = daysToDisplayAgeUnit(r.ageMinDays);
    const maxDisp = daysToDisplayAgeUnit(r.ageMaxDays);
    return {
      id: r.id,
      gender: r.gender,
      minVal: String(minDisp.value),
      minUnit: minDisp.unit,
      maxVal: String(maxDisp.value),
      maxUnit: maxDisp.unit,
      low: r.low === null || r.low === undefined ? '' : String(r.low),
      high: r.high === null || r.high === undefined ? '' : String(r.high),
      displayText: r.displayText,
    };
  });
}
