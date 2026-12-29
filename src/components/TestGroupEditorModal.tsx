import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Droplets,
  FileText,
  Globe2,
  IndianRupee,
  ListChecks,
  Pencil,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { displayAgeUnitToDays } from '../lib/ageRangeUnits';
import { validateTestGroupInput } from '../lib/catalogueValidation';
import { getCloudSyncSnapshot } from '../lib/firebaseSync';
import { isAdminEmail, isContributorEmail } from '../shared/subscriptionHelpers';
import type { ReportType, TestGroup } from '../shared/types';
import BufferedNumberInput from './BufferedNumberInput';
import { EditableCombobox } from './EditableCombobox';
import RichTextEditor from './RichTextEditor';
import ParameterEditorModal, {
  fromDbRanges,
  makeDefaultStudioRange,
  slugifyParamCode,
  type StudioParameter,
} from './testGroups/ParameterEditorModal';

const COMMON_SAMPLE_TYPES = [
  'Serum (SST)',
  'EDTA Whole Blood',
  'Fluoride Plasma',
  'Citrate Plasma',
  'Heparin Plasma',
  'Urine',
  'Stool',
  'Sputum',
  'Swab',
  'CSF / Body Fluid',
  'Semen',
];

const COMMON_METHODS = [
  'Spectrophotometry',
  'Immunoturbidimetry',
  'CLIA',
  'ELISA',
  'Colorimetric',
  'Enzymatic (GOD-POD)',
  'Fully Automated Analyzer',
  'Microscopy',
  'Lateral Flow (Rapid)',
  'Automated Culture',
];

interface TestGroupEditorModalProps {
  initial?: TestGroup | null;
  categories?: string[];
  onClose: () => void;
  onSave: (
    payload: unknown,
    globalShare?: { sendForReview: boolean; publishDirect: boolean; changeNote: string },
  ) => Promise<void>;
}

function parseSampleChips(raw: string): string[] {
  return (raw || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Parses uploaded JSON or CSV parameter definitions into StudioParameter entries. */
function parseImportedParameters(content: string, filename: string): StudioParameter[] {
  const trimmed = content.trim();
  if (!trimmed) return [];
  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('[')) {
    const arr = JSON.parse(trimmed);
    if (!Array.isArray(arr)) throw new Error('JSON must be an array of parameter objects.');
    return arr.map((item: Record<string, unknown>, idx: number) => ({
      code: String(item.code || slugifyParamCode(String(item.name || ''), idx + 1)).toUpperCase(),
      sectionHeading: String(item.sectionHeading || ''),
      name: String(item.name || '').trim(),
      unit: String(item.unit || '').trim(),
      inputType: (item.inputType === 'select' || item.inputType === 'text' ? item.inputType : 'numeric') as 'numeric' | 'text' | 'select',
      optionsText: Array.isArray(item.options) ? item.options.join(', ') : String(item.optionsText || ''),
      formula: String(item.formula || ''),
      formulaDecimals:
        item.formulaDecimals === 0 || item.formulaDecimals === 1 || item.formulaDecimals === 2 || item.formulaDecimals === 3
          ? item.formulaDecimals
          : null,
      isSectionLabel: Boolean(item.isSectionLabel),
      interpretationHtml: String(item.interpretationHtml || ''),
      method: String(item.method || ''),
      ranges: [makeDefaultStudioRange()],
    })).filter((p) => p.name.length > 0);
  }

  // CSV fallback: Name,Unit,Range,Method,Code
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const startIdx = /name/i.test(lines[0]) && /unit|range/i.test(lines[0]) ? 1 : 0;
  return lines
    .slice(startIdx)
    .map((line, idx) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const pName = cols[0] ?? '';
      const pUnit = cols[1] ?? '';
      const pRange = cols[2] ?? '';
      const pMethod = cols[3] ?? '';
      const pCode = cols[4] || slugifyParamCode(pName, idx + 1);
      return {
        code: pCode.toUpperCase(),
        sectionHeading: '',
        name: pName,
        unit: pUnit,
        inputType: 'numeric' as const,
        optionsText: '',
        formula: '',
        formulaDecimals: null,
        isSectionLabel: false,
        interpretationHtml: '',
        method: pMethod,
        ranges: [{ ...makeDefaultStudioRange(), displayText: pRange }],
      };
    })
    .filter((p) => p.name.length > 0);
}

/**
 * Full-screen Reportify Pro-style Test Group Studio with 2-column layout:
 * Left = Name / Report Type + Parameters (`+ Add Parameter`, `Import`, section labels,
 * formula badges) + Word-style `End-of-report summary`; Right = `Sample types` & `Pricing`.
 */
export default function TestGroupEditorModal({
  initial,
  categories = [],
  onClose,
  onSave,
}: TestGroupEditorModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [nameOnReport, setNameOnReport] = useState(initial?.nameOnReport ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [codeTouched, setCodeTouched] = useState(Boolean(initial?.code));
  const [reportType, setReportType] = useState<ReportType>(initial?.reportType ?? 'PARAMETERS');
  const [defaultPlainText, setDefaultPlainText] = useState(initial?.defaultPlainText ?? '');
  const [active, setActive] = useState(initial?.active ?? true);
  const [category, setCategory] = useState(initial?.category ?? 'Biochemistry Report');
  const [mrpText, setMrpText] = useState(String(initial?.mrp ?? 0));
  const [partnerPriceText, setPartnerPriceText] = useState(String(initial?.partnerPrice ?? 0));
  const [sampleChips, setSampleChips] = useState<string[]>(() => parseSampleChips(initial?.sampleType ?? 'Serum (SST)'));
  const [samplePickerOpen, setSamplePickerOpen] = useState(false);
  const [customSample, setCustomSample] = useState('');
  const [defaultMethod, setDefaultMethod] = useState(initial?.defaultMethod ?? '');
  const [defaultRemarks, setDefaultRemarks] = useState(initial?.defaultRemarks ?? '');
  const [params, setParams] = useState<StudioParameter[]>(() =>
    initial?.parameters
      ? initial.parameters.map((p) => ({
          id: p.id,
          code: p.code,
          sectionHeading: p.sectionHeading,
          name: p.name,
          unit: p.unit,
          inputType: p.inputType,
          optionsText: p.options.join(', '),
          formula: p.formula,
          formulaDecimals: p.formulaDecimals ?? null,
          isSectionLabel: Boolean(p.isSectionLabel),
          interpretationHtml: p.interpretationHtml ?? '',
          method: p.method,
          ranges: fromDbRanges(p.ranges),
        }))
      : [],
  );

  const [editingParamIdx, setEditingParamIdx] = useState<number | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const cloudUser = getCloudSyncSnapshot().user;
  const canContributorSubmit = isContributorEmail(cloudUser?.email, cloudUser?.emailVerified ?? false);
  const canAdminPublish = isAdminEmail(cloudUser?.email, cloudUser?.emailVerified ?? false);
  const [sendToAdmin, setSendToAdmin] = useState(false);
  const [publishDirect, setPublishDirect] = useState(false);
  const [changeNote, setChangeNote] = useState('');

  const mrpNum = Number(mrpText) || 0;
  const partnerNum = Number(partnerPriceText) || 0;
  const discountDiff = useMemo(() => {
    if (mrpNum <= 0 || partnerNum <= 0 || partnerNum >= mrpNum) return null;
    const saved = mrpNum - partnerNum;
    const pct = Math.round((saved / mrpNum) * 100);
    return { saved, pct };
  }, [mrpNum, partnerNum]);

  const moveParameter = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= params.length) return;
    setParams((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const toggleSampleChip = (chip: string) => {
    setSampleChips((prev) =>
      prev.includes(chip) ? prev.filter((x) => x !== chip) : [...prev, chip],
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const imported = parseImportedParameters(text, file.name);
      if (imported.length === 0) {
        setError('No valid parameters found in the selected file.');
        return;
      }
      setParams((prev) => [...prev, ...imported]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import parameters.');
    }
  };

  const handleSave = async () => {
    setSubmitAttempted(true);
    setError(null);
    const effectiveCode = (code.trim() || slugifyParamCode(name, 1)).toUpperCase();
    const parseOptNum = (raw: string): number | null => (raw.trim() === '' ? null : Number(raw));

    const normalizedParams = params.map((p, idx) => ({
      id: p.id,
      code: p.code.trim(),
      sectionHeading: p.sectionHeading.trim(),
      name: p.name.trim(),
      unit: p.isSectionLabel ? '' : p.unit.trim(),
      inputType: p.isSectionLabel ? 'text' : p.inputType,
      options: p.isSectionLabel
        ? []
        : p.optionsText
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean),
      formula: p.isSectionLabel ? '' : p.formula.trim(),
      formulaDecimals: p.isSectionLabel ? null : p.formulaDecimals,
      isSectionLabel: Boolean(p.isSectionLabel),
      interpretationHtml: p.interpretationHtml.trim(),
      method: p.isSectionLabel ? '' : p.method.trim(),
      sortOrder: idx + 1,
      ranges: p.isSectionLabel
        ? []
        : p.ranges.map((r) => {
            const minNum = r.minVal.trim() === '' ? Number.NaN : Number(r.minVal);
            const maxNum = r.maxVal.trim() === '' ? Number.NaN : Number(r.maxVal);
            return {
              id: r.id,
              gender: r.gender,
              ageMinDays: Number.isNaN(minNum) ? Number.NaN : displayAgeUnitToDays(minNum, r.minUnit),
              ageMaxDays: Number.isNaN(maxNum) ? Number.NaN : displayAgeUnitToDays(maxNum, r.maxUnit),
              low: parseOptNum(r.low),
              high: parseOptNum(r.high),
              displayText:
                r.displayText.trim() ||
                (r.low.trim() && r.high.trim() ? `${r.low.trim()} - ${r.high.trim()}` : ''),
            };
          }),
    }));

    const effectiveParams = reportType === 'PLAIN_TEXT' ? [] : normalizedParams;
    const validationErr = validateTestGroupInput({
      code: effectiveCode,
      name,
      reportType,
      mrp: mrpText.trim() === '' ? Number.NaN : Number(mrpText),
      partnerPrice: partnerPriceText.trim() === '' ? 0 : Number(partnerPriceText),
      parameters: effectiveParams,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          id: initial?.id,
          code: effectiveCode,
          name: name.trim(),
          nameOnReport: nameOnReport.trim(),
          reportType,
          defaultPlainText: reportType === 'PLAIN_TEXT' ? defaultPlainText.trim() : '',
          category: category.trim(),
          mrp: Number(mrpText) || 0,
          partnerPrice: Number(partnerPriceText) || 0,
          sampleType: sampleChips.join(', '),
          defaultMethod: defaultMethod.trim(),
          defaultRemarks: defaultRemarks.trim(),
          active,
          parameters: effectiveParams,
        },
        canContributorSubmit || canAdminPublish
          ? {
              sendForReview: canContributorSubmit && sendToAdmin,
              publishDirect: canAdminPublish && publishDirect,
              changeNote: changeNote.trim(),
            }
          : undefined,
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 w-screen h-screen bg-slate-100/95 flex flex-col overflow-hidden">
      {/* Top Studio Header */}
      <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to test groups"
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900 text-lg leading-tight truncate">
              {initial ? `Edit test group — ${initial.name}` : 'New test group'}
            </h2>
            <p className="text-xs text-slate-500">Define how this test is entered and printed</p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Active
          </label>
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
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
          >
            {saving ? 'Saving...' : 'Save Test Group'}
          </button>
        </div>
      </header>

      {/* Scrollable 2-Column Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[1440px] mx-auto p-5 space-y-4">
          {error && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN */}
            <div className="lg:col-span-8 space-y-4">
              {/* Card 1: Basic Info & Report Type */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Name *</label>
                    <input
                      value={name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setName(val);
                        if (!codeTouched && !initial) {
                          setCode(val.trim() ? slugifyParamCode(val, 1) : '');
                        }
                      }}
                      placeholder="Enter test group name"
                      className={`w-full px-3.5 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
                        submitAttempted && !name.trim()
                          ? 'border-rose-500 bg-rose-50/40 ring-1 ring-rose-500/30'
                          : 'border-slate-200'
                      }`}
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Name on Report
                    </label>
                    <input
                      value={nameOnReport}
                      onChange={(e) => setNameOnReport(e.target.value)}
                      placeholder="Enter name for report"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Report Type
                    </label>
                    <div className="flex bg-slate-100 rounded-full p-1">
                      <button
                        type="button"
                        onClick={() => setReportType('PARAMETERS')}
                        className={`flex-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                          reportType === 'PARAMETERS'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Parameter
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportType('PLAIN_TEXT')}
                        className={`flex-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                          reportType === 'PLAIN_TEXT'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Plain Text
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-3 border-t border-slate-100">
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Test Code *
                    </label>
                    <input
                      value={code}
                      onChange={(e) => {
                        setCodeTouched(true);
                        setCode(e.target.value.toUpperCase().replace(/\s+/g, '_'));
                      }}
                      placeholder="e.g. LFT"
                      className={`w-full px-3 py-2 border rounded-xl text-xs font-mono uppercase ${
                        submitAttempted && !code.trim() && !name.trim()
                          ? 'border-rose-500 bg-rose-50/40'
                          : 'border-slate-200'
                      }`}
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category / Department
                    </label>
                    <EditableCombobox
                      value={category}
                      onChange={setCategory}
                      options={[
                        ...new Set([
                          'Biochemistry Report',
                          'Hematology Report',
                          'Serology Report',
                          'Microbiology Report',
                          'Clinical Pathology',
                          'Hormone Assay',
                          ...categories,
                        ]),
                      ]}
                      placeholder="Select or type category"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Default Method
                    </label>
                    <EditableCombobox
                      value={defaultMethod}
                      onChange={setDefaultMethod}
                      options={COMMON_METHODS}
                      placeholder="Optional test method"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Parameters OR Plain Text */}
              {reportType === 'PLAIN_TEXT' ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <h3 className="font-bold text-slate-900 text-base">
                      Default Report Template (Plain Text / Narrative)
                    </h3>
                  </div>
                  <RichTextEditor
                    value={defaultPlainText}
                    onChange={setDefaultPlainText}
                    placeholder="Write default narrative report format, culture sensitivity table, or pathology template..."
                    minHeightPx={220}
                    ariaLabel="Default narrative report template"
                  />
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <ListChecks className="w-5 h-5 text-blue-600" />
                      <h3 className="font-bold text-slate-900 text-base">Parameters</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                        {params.length} {params.length === 1 ? 'test' : 'tests'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.json,text/csv,application/json"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Upload className="w-3.5 h-3.5" /> Import
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingParamIdx('new')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Parameter
                      </button>
                    </div>
                  </div>

                  {params.length === 0 ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-3">
                      <div className="text-sm text-slate-500 font-medium">No tests added yet</div>
                      <button
                        type="button"
                        onClick={() => setEditingParamIdx('new')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add First Parameter
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      {params.map((p, idx) => {
                        const rangeSummary = p.ranges
                          .map((r) => `${r.gender}: ${r.displayText || (r.low || r.high ? `${r.low}-${r.high}` : '-')}`)
                          .slice(0, 2)
                          .join(' • ');
                        return (
                          <div
                            key={`${p.code}-${idx}`}
                            className={`px-4 py-3 flex items-center justify-between gap-3 ${
                              p.isSectionLabel ? 'bg-slate-50' : 'bg-white hover:bg-slate-50/60'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {p.isSectionLabel ? (
                                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold uppercase">
                                    Section
                                  </span>
                                ) : (
                                  <span className="font-mono text-[11px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded">
                                    {p.code}
                                  </span>
                                )}
                                <span
                                  className={`text-sm font-semibold ${
                                    p.isSectionLabel ? 'underline text-slate-800' : 'text-slate-900'
                                  }`}
                                >
                                  {p.name}
                                </span>
                                {!p.isSectionLabel && p.unit && (
                                  <span className="text-xs text-slate-500">({p.unit})</span>
                                )}
                                {!p.isSectionLabel && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium capitalize">
                                    {p.inputType === 'select' ? 'Options' : p.inputType}
                                  </span>
                                )}
                                {p.formula?.trim() && (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-mono font-semibold">
                                    fx: {p.formula}
                                    {p.formulaDecimals ? ` (.${'0'.repeat(p.formulaDecimals)})` : ''}
                                  </span>
                                )}
                                {p.interpretationHtml?.trim() && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                    Interpretation
                                  </span>
                                )}
                              </div>
                              {!p.isSectionLabel && (rangeSummary || p.method) && (
                                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                  {rangeSummary}
                                  {rangeSummary && p.method ? ' • ' : ''}
                                  {p.method}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingParamIdx(idx)}
                                title="Edit parameter"
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveParameter(idx, -1)}
                                disabled={idx === 0}
                                title="Move up"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveParameter(idx, 1)}
                                disabled={idx === params.length - 1}
                                title="Move down"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setParams((prev) => prev.filter((_, i) => i !== idx))}
                                title="Delete parameter"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Card 3: End-of-report summary */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-slate-900 text-base">End-of-report summary</h3>
                </div>
                <RichTextEditor
                  value={defaultRemarks}
                  onChange={setDefaultRemarks}
                  placeholder="Optional default remarks, clinical correlation notes, or reference table printed below the test..."
                  minHeightPx={125}
                  ariaLabel="End-of-report summary"
                />
              </div>
            </div>

            {/* RIGHT COLUMN */}
            <div className="lg:col-span-4 space-y-4">
              {/* Sample types */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-slate-900 text-base">Sample types</h3>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Which sample type(s) does this test require? Drives the barcode labels shown during booking and collection.
                </p>

                {sampleChips.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {sampleChips.map((chip) => (
                      <span
                        key={chip}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium"
                      >
                        {chip}
                        <button
                          type="button"
                          onClick={() => toggleSampleChip(chip)}
                          className="text-blue-500 hover:text-rose-600"
                          aria-label={`Remove ${chip}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-slate-400">No sample types selected yet</div>
                )}

                <button
                  type="button"
                  onClick={() => setSamplePickerOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" /> Choose sample types
                </button>

                {samplePickerOpen && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_SAMPLE_TYPES.map((st) => {
                        const selected = sampleChips.includes(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => toggleSampleChip(st)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                              selected
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        value={customSample}
                        onChange={(e) => setCustomSample(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customSample.trim()) {
                            e.preventDefault();
                            if (!sampleChips.includes(customSample.trim())) {
                              setSampleChips((prev) => [...prev, customSample.trim()]);
                            }
                            setCustomSample('');
                          }
                        }}
                        placeholder="Custom sample type..."
                        className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!customSample.trim()) return;
                          if (!sampleChips.includes(customSample.trim())) {
                            setSampleChips((prev) => [...prev, customSample.trim()]);
                          }
                          setCustomSample('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Pricing */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-blue-600" />
                  <h3 className="font-bold text-slate-900 text-base">Pricing</h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      MRP (₹)
                    </label>
                    <BufferedNumberInput
                      min={0}
                      required
                      value={mrpText}
                      ariaLabel="MRP"
                      onValueChange={(_n, raw) => setMrpText(raw)}
                      placeholder="0"
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Partner price (₹)
                    </label>
                    <BufferedNumberInput
                      min={0}
                      value={partnerPriceText}
                      ariaLabel="Partner price"
                      onValueChange={(_n, raw) => setPartnerPriceText(raw)}
                      placeholder="0"
                      className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white"
                    />
                  </div>
                </div>
                <div className="text-xs text-slate-500">
                  {discountDiff ? (
                    <span className="text-emerald-700 font-semibold">
                      Partner margin: ₹{discountDiff.saved.toFixed(2)} ({discountDiff.pct}% off MRP)
                    </span>
                  ) : (
                    'Enter MRP and Partner price to see the discount margin.'
                  )}
                </div>
              </div>

              {/* Contributor / Admin Global Catalogue Sync */}
              {(canContributorSubmit || canAdminPublish) && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                  {canContributorSubmit && (
                    <div className="space-y-2">
                      <label className="flex items-start gap-2 text-xs font-semibold text-blue-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sendToAdmin}
                          onChange={(e) => setSendToAdmin(e.target.checked)}
                          className="mt-0.5 rounded border-blue-300 text-blue-600"
                        />
                        <Send className="w-3.5 h-3.5 text-blue-600 mt-0.5 shrink-0" />
                        <span>Send to Admin (for all Report-X users)</span>
                      </label>
                      {sendToAdmin && (
                        <input
                          value={changeNote}
                          onChange={(e) => setChangeNote(e.target.value)}
                          placeholder="Optional note for Admin (e.g. Updated ranges)"
                          className="w-full px-3 py-2 border border-blue-200 rounded-lg text-xs bg-white"
                        />
                      )}
                    </div>
                  )}
                  {canAdminPublish && (
                    <label className="flex items-start gap-2 text-xs font-semibold text-purple-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishDirect}
                        onChange={(e) => setPublishDirect(e.target.checked)}
                        className="mt-0.5 rounded border-purple-300 text-purple-600"
                      />
                      <Globe2 className="w-3.5 h-3.5 text-purple-600 mt-0.5 shrink-0" />
                      <span>Also publish to Global Test Catalogue (all members)</span>
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add / Edit Parameter Modal */}
      <ParameterEditorModal
        open={editingParamIdx !== null}
        initial={
          typeof editingParamIdx === 'number' ? params[editingParamIdx] ?? null : null
        }
        siblingParams={params}
        nextIndex={params.length + 1}
        onClose={() => setEditingParamIdx(null)}
        onSave={(savedParam) => {
          if (editingParamIdx === 'new') {
            setParams((prev) => [...prev, savedParam]);
          } else if (typeof editingParamIdx === 'number') {
            setParams((prev) =>
              prev.map((x, i) => (i === editingParamIdx ? savedParam : x)),
            );
          }
          setEditingParamIdx(null);
        }}
      />
    </div>
  );
}
