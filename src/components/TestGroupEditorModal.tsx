import { useState } from 'react';
import { ArrowDown, ArrowUp, Globe2, Plus, Send, Trash2, X } from 'lucide-react';
import { EditableCombobox } from './EditableCombobox';
import { daysToDisplayAgeUnit, displayAgeUnitToDays } from '../lib/ageRangeUnits';
import { validateTestGroupInput } from '../lib/catalogueValidation';
import { getCloudSyncSnapshot } from '../lib/firebaseSync';
import { isAdminEmail, isContributorEmail } from '../shared/subscriptionHelpers';
import type { AgeUnit, ParameterInputType, RangeGender, ReportType, TestGroup } from '../shared/types';

interface EditableRange {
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

interface EditableParameter {
  id?: string;
  code: string;
  sectionHeading: string;
  name: string;
  unit: string;
  inputType: ParameterInputType;
  optionsText: string;
  formula: string;
  method: string;
  ranges: EditableRange[];
}

interface TestGroupEditorModalProps {
  initial?: TestGroup | null;
  categories?: string[];
  onClose: () => void;
  onSave: (
    payload: unknown,
    globalShare?: { sendForReview: boolean; publishDirect: boolean; changeNote: string },
  ) => Promise<void>;
}

function makeDefaultRange(): EditableRange {
  return {
    gender: 'Any',
    minVal: '0',
    minUnit: 'Days',
    maxVal: '120',
    maxUnit: 'Years',
    low: '',
    high: '',
    displayText: '',
  };
}

export default function TestGroupEditorModal({
  initial,
  categories = [],
  onClose,
  onSave,
}: TestGroupEditorModalProps) {
  const [code, setCode] = useState(initial?.code ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [nameOnReport, setNameOnReport] = useState(initial?.nameOnReport ?? '');
  const [reportType, setReportType] = useState<ReportType>(initial?.reportType ?? 'PARAMETERS');
  const [defaultPlainText, setDefaultPlainText] = useState(initial?.defaultPlainText ?? '');
  const [active, setActive] = useState(initial?.active ?? true);
  const [category, setCategory] = useState(initial?.category ?? 'Biochemistry Report');
  const [mrp, setMrp] = useState(String(initial?.mrp ?? 0));
  const [partnerPrice, setPartnerPrice] = useState(String(initial?.partnerPrice ?? 0));
  const [sampleType, setSampleType] = useState(initial?.sampleType ?? 'Serum (SST)');
  const [defaultMethod, setDefaultMethod] = useState(initial?.defaultMethod ?? '');
  const [defaultRemarks, setDefaultRemarks] = useState(initial?.defaultRemarks ?? '');
  const [params, setParams] = useState<EditableParameter[]>(
    initial?.parameters.map((p) => ({
      id: p.id,
      code: p.code,
      sectionHeading: p.sectionHeading,
      name: p.name,
      unit: p.unit,
      inputType: p.inputType,
      optionsText: p.options.join(', '),
      formula: p.formula,
      method: p.method,
      ranges: p.ranges.map((r) => {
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
      }),
    })) ?? [
      {
        code: 'P1',
        sectionHeading: '',
        name: '',
        unit: '',
        inputType: 'numeric',
        optionsText: '',
        formula: '',
        method: '',
        ranges: [makeDefaultRange()],
      },
    ],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cloudUser = getCloudSyncSnapshot().user;
  const canContributorSubmit = isContributorEmail(cloudUser?.email, cloudUser?.emailVerified ?? false);
  const canAdminPublish = isAdminEmail(cloudUser?.email, cloudUser?.emailVerified ?? false);
  const [sendToAdmin, setSendToAdmin] = useState(false);
  const [publishDirect, setPublishDirect] = useState(false);
  const [changeNote, setChangeNote] = useState('');

  const addParameter = () => {
    setParams((prev) => [
      ...prev,
      {
        code: `P${prev.length + 1}`,
        sectionHeading: '',
        name: '',
        unit: '',
        inputType: 'numeric',
        optionsText: '',
        formula: '',
        method: '',
        ranges: [makeDefaultRange()],
      },
    ]);
  };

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

  const handleSave = async () => {
    const parseRequiredNum = (raw: string): number => (raw.trim() === '' ? Number.NaN : Number(raw));
    const parseOptionalNum = (raw: string): number | null => (raw.trim() === '' ? null : Number(raw));

    const normalizedParams = params.map((p, idx) => ({
      id: p.id,
      code: p.code.trim(),
      sectionHeading: p.sectionHeading.trim(),
      name: p.name.trim(),
      unit: p.unit.trim(),
      inputType: p.inputType,
      options: p.optionsText
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      formula: p.formula.trim(),
      method: p.method.trim(),
      sortOrder: idx + 1,
      ranges: p.ranges.map((r) => {
        const minNum = parseRequiredNum(r.minVal);
        const maxNum = parseRequiredNum(r.maxVal);
        return {
          id: r.id,
          gender: r.gender,
          ageMinDays: Number.isNaN(minNum) ? Number.NaN : displayAgeUnitToDays(minNum, r.minUnit),
          ageMaxDays: Number.isNaN(maxNum) ? Number.NaN : displayAgeUnitToDays(maxNum, r.maxUnit),
          low: parseOptionalNum(r.low),
          high: parseOptionalNum(r.high),
          displayText:
            r.displayText.trim() ||
            (r.low.trim() && r.high.trim() ? `${r.low.trim()} - ${r.high.trim()}` : ''),
        };
      }),
    }));

    const effectiveParams = reportType === 'PLAIN_TEXT' ? [] : normalizedParams;
    const validationErr = validateTestGroupInput({
      code,
      name,
      reportType,
      mrp: Number(mrp),
      partnerPrice: Number(partnerPrice),
      parameters: effectiveParams,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          id: initial?.id,
          code: code.trim(),
          name: name.trim(),
          nameOnReport: nameOnReport.trim(),
          reportType,
          defaultPlainText: reportType === 'PLAIN_TEXT' ? defaultPlainText.trim() : '',
          category: category.trim(),
          mrp: Number(mrp) || 0,
          partnerPrice: Number(partnerPrice) || 0,
          sampleType: sampleType.trim(),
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
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-5xl max-h-[90vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-slate-900 text-base">
            {initial ? `Edit Test Group — ${initial.code}` : 'New Custom Test Group'}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Test Code *</label>
              <input value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Test Group Name *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
              <EditableCombobox
                value={category}
                onChange={setCategory}
                options={categories}
                ariaLabel="Category"
                placeholder="Select or type department"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Name on Report (Print Title)</label>
              <input
                value={nameOnReport}
                onChange={(e) => setNameOnReport(e.target.value)}
                placeholder="(defaults to Test Name)"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Report Format</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setReportType('PARAMETERS')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    reportType === 'PARAMETERS'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Parameter Table
                </button>
                <button
                  type="button"
                  onClick={() => setReportType('PLAIN_TEXT')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    reportType === 'PLAIN_TEXT'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Plain Text / Narrative
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">MRP (₹)</label>
              <input type="number" value={mrp} onChange={(e) => setMrp(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Partner Price (₹)</label>
              <input type="number" value={partnerPrice} onChange={(e) => setPartnerPrice(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Sample Type</label>
              <EditableCombobox
                value={sampleType}
                onChange={setSampleType}
                ariaLabel="Sample Type"
                placeholder="Select or type sample"
                options={[
                  'Serum (SST)',
                  'EDTA Whole Blood',
                  'Plasma (Fluoride)',
                  'Citrate Plasma',
                  'Urine',
                  'Stool',
                  'Swab',
                  'Sputum',
                  'CSF / Fluid',
                ]}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Default Method</label>
              <EditableCombobox
                value={defaultMethod}
                onChange={setDefaultMethod}
                ariaLabel="Default Method"
                placeholder="Select or type method"
                options={[
                  'Automated Analyzer',
                  'Colorimetric / Photometry',
                  'CLIA / Chemiluminescence',
                  'ELISA',
                  'Immunoturbidimetry',
                  'ISE',
                  'Microscopy',
                  'Rapid Card / ICT',
                  'HPLC',
                ]}
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-slate-600 mb-1">Default Remarks / Interpretation (pre-filled when ordered)</label>
              <input
                value={defaultRemarks}
                onChange={(e) => setDefaultRemarks(e.target.value)}
                placeholder="Optional default pathologist impression or clinical note..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            {initial && (
              <div className="sm:col-span-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Active in catalogue (uncheck to archive)
                </label>
              </div>
            )}
          </div>

          {reportType === 'PLAIN_TEXT' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block font-semibold text-slate-900 text-sm">
                  Default Narrative Template
                </label>
                <span className="text-[11px] text-slate-500">
                  Use <code className="px-1 py-0.5 bg-slate-100 rounded font-mono">**bold**</code> for headings/labels
                </span>
              </div>
              <textarea
                rows={8}
                value={defaultPlainText}
                onChange={(e) => setDefaultPlainText(e.target.value)}
                placeholder={'Default Narrative Template — use **bold** for headings/labels, e.g. **Organism Isolated:**'}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          ) : (
            <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">Parameters & Age/Gender Reference Ranges</h3>
              <button
                type="button"
                onClick={addParameter}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium hover:bg-blue-100"
              >
                <Plus className="w-3.5 h-3.5" /> Add Parameter
              </button>
            </div>

            {params.map((p, pIdx) => (
              <div key={pIdx} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                  <input
                    value={p.code}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, code: e.target.value } : x)))
                    }
                    placeholder="Code (e.g. HB)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white font-mono"
                  />
                  <input
                    value={p.name}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, name: e.target.value } : x)))
                    }
                    placeholder="Parameter Name"
                    className="sm:col-span-2 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  />
                  <input
                    value={p.sectionHeading}
                    onChange={(e) =>
                      setParams((prev) =>
                        prev.map((x, i) => (i === pIdx ? { ...x, sectionHeading: e.target.value } : x)),
                      )
                    }
                    placeholder="Section Heading"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  />
                  <input
                    value={p.unit}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, unit: e.target.value } : x)))
                    }
                    placeholder="Unit"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  />
                  <div className="flex gap-1 items-center">
                    <select
                      value={p.inputType}
                      onChange={(e) =>
                        setParams((prev) =>
                          prev.map((x, i) => (i === pIdx ? { ...x, inputType: e.target.value as ParameterInputType } : x)),
                        )
                      }
                      className="flex-1 px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    >
                      <option value="numeric">Numeric</option>
                      <option value="text">Text</option>
                      <option value="select">Dropdown</option>
                    </select>
                    <button
                      type="button"
                      disabled={pIdx === 0}
                      onClick={() => moveParameter(pIdx, -1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pIdx === params.length - 1}
                      onClick={() => moveParameter(pIdx, 1)}
                      className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setParams((prev) => prev.filter((_, i) => i !== pIdx))}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={p.formula}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, formula: e.target.value } : x)))
                    }
                    placeholder="Derived Formula (optional, e.g. TBIL - DBIL)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white font-mono"
                  />
                  <input
                    value={p.method}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, method: e.target.value } : x)))
                    }
                    placeholder="Parameter Method (optional)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  />
                  {p.inputType === 'select' && (
                    <input
                      value={p.optionsText}
                      onChange={(e) =>
                        setParams((prev) =>
                          prev.map((x, i) => (i === pIdx ? { ...x, optionsText: e.target.value } : x)),
                        )
                      }
                      placeholder="Dropdown options (comma separated)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  )}
                </div>

                {/* Ranges */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Reference Ranges (Age brackets in Days / Months / Years)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setParams((prev) =>
                          prev.map((x, i) =>
                            i === pIdx ? { ...x, ranges: [...x.ranges, makeDefaultRange()] } : x,
                          ),
                        )
                      }
                      className="text-blue-600 font-medium hover:underline"
                    >
                      + Add Range
                    </button>
                  </div>

                  {p.ranges.map((r, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-12 gap-1.5 items-center">
                      <select
                        value={r.gender}
                        onChange={(e) =>
                          setParams((prev) =>
                            prev.map((x, i) =>
                              i === pIdx
                                ? {
                                    ...x,
                                    ranges: x.ranges.map((rr, j) =>
                                      j === rIdx ? { ...rr, gender: e.target.value as RangeGender } : rr,
                                    ),
                                  }
                                : x,
                            ),
                          )
                        }
                        className="col-span-2 px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                      >
                        <option value="Any">Any</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>

                      <div className="col-span-3 flex">
                        <input
                          type="number"
                          min={0}
                          value={r.minVal}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      ranges: x.ranges.map((rr, j) =>
                                        j === rIdx ? { ...rr, minVal: e.target.value } : rr,
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                          placeholder="Min"
                          className="w-1/2 px-1.5 py-1 border border-slate-200 rounded-l text-xs bg-white"
                        />
                        <select
                          value={r.minUnit}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      ranges: x.ranges.map((rr, j) =>
                                        j === rIdx ? { ...rr, minUnit: e.target.value as AgeUnit } : rr,
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                          className="w-1/2 px-1 py-1 border border-l-0 border-slate-200 rounded-r text-[11px] bg-white"
                        >
                          <option value="Days">D</option>
                          <option value="Months">M</option>
                          <option value="Years">Y</option>
                        </select>
                      </div>

                      <div className="col-span-3 flex">
                        <input
                          type="number"
                          min={0}
                          value={r.maxVal}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      ranges: x.ranges.map((rr, j) =>
                                        j === rIdx ? { ...rr, maxVal: e.target.value } : rr,
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                          placeholder="Max"
                          className="w-1/2 px-1.5 py-1 border border-slate-200 rounded-l text-xs bg-white"
                        />
                        <select
                          value={r.maxUnit}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      ranges: x.ranges.map((rr, j) =>
                                        j === rIdx ? { ...rr, maxUnit: e.target.value as AgeUnit } : rr,
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                          className="w-1/2 px-1 py-1 border border-l-0 border-slate-200 rounded-r text-[11px] bg-white"
                        >
                          <option value="Days">D</option>
                          <option value="Months">M</option>
                          <option value="Years">Y</option>
                        </select>
                      </div>

                      <input
                        value={r.low}
                        onChange={(e) =>
                          setParams((prev) =>
                            prev.map((x, i) =>
                              i === pIdx
                                ? {
                                    ...x,
                                    ranges: x.ranges.map((rr, j) => (j === rIdx ? { ...rr, low: e.target.value } : rr)),
                                  }
                                : x,
                            ),
                          )
                        }
                        placeholder="Low"
                        className="col-span-1 px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                      />
                      <input
                        value={r.high}
                        onChange={(e) =>
                          setParams((prev) =>
                            prev.map((x, i) =>
                              i === pIdx
                                ? {
                                    ...x,
                                    ranges: x.ranges.map((rr, j) => (j === rIdx ? { ...rr, high: e.target.value } : rr)),
                                  }
                                : x,
                            ),
                          )
                        }
                        placeholder="High"
                        className="col-span-1 px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                      />
                      <div className="col-span-2 flex gap-1">
                        <input
                          value={r.displayText}
                          onChange={(e) =>
                            setParams((prev) =>
                              prev.map((x, i) =>
                                i === pIdx
                                  ? {
                                      ...x,
                                      ranges: x.ranges.map((rr, j) =>
                                        j === rIdx ? { ...rr, displayText: e.target.value } : rr,
                                      ),
                                    }
                                  : x,
                              ),
                            )
                          }
                          placeholder="Display"
                          className="w-full px-1.5 py-1 border border-slate-200 rounded text-xs bg-white"
                        />
                        {p.ranges.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setParams((prev) =>
                                prev.map((x, i) =>
                                  i === pIdx ? { ...x, ranges: x.ranges.filter((_, j) => j !== rIdx) } : x,
                                ),
                              )
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex-1 min-w-[240px]">
            {canContributorSubmit && (
              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendToAdmin}
                    onChange={(e) => setSendToAdmin(e.target.checked)}
                    className="rounded border-blue-300 text-blue-600"
                  />
                  <Send className="w-3.5 h-3.5 text-blue-600" />
                  <span>Send to Admin (for all Report-X users)</span>
                </label>
                {sendToAdmin && (
                  <input
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Optional note for Admin (e.g. Updated ranges / New test)"
                    className="w-full max-w-md block px-2.5 py-1 border border-blue-200 rounded-md text-xs bg-white"
                  />
                )}
              </div>
            )}
            {canAdminPublish && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-purple-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={publishDirect}
                  onChange={(e) => setPublishDirect(e.target.checked)}
                  className="rounded border-purple-300 text-purple-600"
                />
                <Globe2 className="w-3.5 h-3.5 text-purple-600" />
                <span>Also publish to Global Test Catalogue (all members)</span>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium">
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : 'Save Test Group'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
