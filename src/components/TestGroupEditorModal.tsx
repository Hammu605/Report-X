import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { validateTestGroupInput } from '../lib/catalogueValidation';
import type { ParameterInputType, RangeGender, TestGroup } from '../shared/types';

interface EditableRange {
  id?: string;
  gender: RangeGender;
  ageMinDays: string;
  ageMaxDays: string;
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
  onClose: () => void;
  onSave: (payload: unknown) => Promise<void>;
}

export default function TestGroupEditorModal({ initial, onClose, onSave }: TestGroupEditorModalProps) {
  const [code, setCode] = useState(initial?.code ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'Biochemistry Report');
  const [mrp, setMrp] = useState(String(initial?.mrp ?? 0));
  const [partnerPrice, setPartnerPrice] = useState(String(initial?.partnerPrice ?? 0));
  const [sampleType, setSampleType] = useState(initial?.sampleType ?? 'Serum (SST)');
  const [defaultMethod, setDefaultMethod] = useState(initial?.defaultMethod ?? '');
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
      ranges: p.ranges.map((r) => ({
        id: r.id,
        gender: r.gender,
        ageMinDays: String(r.ageMinDays),
        ageMaxDays: String(r.ageMaxDays),
        low: r.low === null || r.low === undefined ? '' : String(r.low),
        high: r.high === null || r.high === undefined ? '' : String(r.high),
        displayText: r.displayText,
      })),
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
        ranges: [{ gender: 'Any', ageMinDays: '0', ageMaxDays: '45000', low: '', high: '', displayText: '' }],
      },
    ],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
        ranges: [{ gender: 'Any', ageMinDays: '0', ageMaxDays: '45000', low: '', high: '', displayText: '' }],
      },
    ]);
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
      ranges: p.ranges.map((r) => ({
        id: r.id,
        gender: r.gender,
        ageMinDays: parseRequiredNum(r.ageMinDays),
        ageMaxDays: parseRequiredNum(r.ageMaxDays),
        low: parseOptionalNum(r.low),
        high: parseOptionalNum(r.high),
        displayText:
          r.displayText.trim() ||
          (r.low.trim() && r.high.trim() ? `${r.low.trim()} - ${r.high.trim()}` : ''),
      })),
    }));

    const validationErr = validateTestGroupInput({
      code,
      name,
      parameters: normalizedParams,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        id: initial?.id,
        code: code.trim(),
        name: name.trim(),
        category: category.trim(),
        mrp: Number(mrp) || 0,
        partnerPrice: Number(partnerPrice) || 0,
        sampleType: sampleType.trim(),
        defaultMethod: defaultMethod.trim(),
        active: true,
        parameters: normalizedParams,
      });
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
              <input value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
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
              <input value={sampleType} onChange={(e) => setSampleType(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Default Method</label>
              <input value={defaultMethod} onChange={(e) => setDefaultMethod(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
          </div>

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
                  <div className="flex gap-1.5">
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
                      onClick={() => setParams((prev) => prev.filter((_, i) => i !== pIdx))}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    value={p.formula}
                    onChange={(e) =>
                      setParams((prev) => prev.map((x, i) => (i === pIdx ? { ...x, formula: e.target.value } : x)))
                    }
                    placeholder="Derived Formula (optional, e.g. TBIL - DBIL)"
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white font-mono"
                  />
                  {p.inputType === 'select' && (
                    <input
                      value={p.optionsText}
                      onChange={(e) =>
                        setParams((prev) =>
                          prev.map((x, i) => (i === pIdx ? { ...x, optionsText: e.target.value } : x)),
                        )
                      }
                      placeholder="Dropdown options (comma separated, e.g. Negative, Positive)"
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    />
                  )}
                </div>

                {/* Ranges */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Reference Ranges (Age in days, 0–45000 = all ages)</span>
                    <button
                      type="button"
                      onClick={() =>
                        setParams((prev) =>
                          prev.map((x, i) =>
                            i === pIdx
                              ? {
                                  ...x,
                                  ranges: [
                                    ...x.ranges,
                                    { gender: 'Any', ageMinDays: '0', ageMaxDays: '45000', low: '', high: '', displayText: '' },
                                  ],
                                }
                              : x,
                          ),
                        )
                      }
                      className="text-blue-600 font-medium hover:underline"
                    >
                      + Add Range
                    </button>
                  </div>

                  {p.ranges.map((r, rIdx) => (
                    <div key={rIdx} className="grid grid-cols-6 gap-2 items-center">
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
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                      >
                        <option value="Any">Any</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                      <input
                        type="number"
                        value={r.ageMinDays}
                        onChange={(e) =>
                          setParams((prev) =>
                            prev.map((x, i) =>
                              i === pIdx
                                ? {
                                    ...x,
                                    ranges: x.ranges.map((rr, j) =>
                                      j === rIdx ? { ...rr, ageMinDays: e.target.value } : rr,
                                    ),
                                  }
                                : x,
                            ),
                          )
                        }
                        placeholder="Min days"
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                      />
                      <input
                        type="number"
                        value={r.ageMaxDays}
                        onChange={(e) =>
                          setParams((prev) =>
                            prev.map((x, i) =>
                              i === pIdx
                                ? {
                                    ...x,
                                    ranges: x.ranges.map((rr, j) =>
                                      j === rIdx ? { ...rr, ageMaxDays: e.target.value } : rr,
                                    ),
                                  }
                                : x,
                            ),
                          )
                        }
                        placeholder="Max days"
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                      />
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
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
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
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                      />
                      <div className="flex gap-1">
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
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs bg-white"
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
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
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
  );
}
