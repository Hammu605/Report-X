import { useEffect, useMemo, useState } from 'react';
import { Activity, Download, Plus, Printer, X } from 'lucide-react';
import BufferedNumberInput from '../components/BufferedNumberInput';
import { computeLeveyJenningsPoints } from '../lib/ageRangeUnits';
import { labApi } from '../lib/api';
import { sanitizeFilename } from '../shared/calculations';
import { buildQcReportHtml } from '../shared/printTemplates';
import type { QcControl, QcEntry } from '../shared/types';

export default function QcLogsPage() {
  const [controls, setControls] = useState<QcControl[]>([]);
  const [selectedControlId, setSelectedControlId] = useState<string>('');
  const [entries, setEntries] = useState<QcEntry[]>([]);

  const [newCtrlOpen, setNewCtrlOpen] = useState(false);
  const [testName, setTestName] = useState('');
  const [parameterName, setParameterName] = useState('');
  const [controlLevel, setControlLevel] = useState('Normal Level 1');
  const [lotNumber, setLotNumber] = useState('');
  const [unit, setUnit] = useState('mg/dL');
  const [targetMean, setTargetMean] = useState('100');
  const [sd, setSd] = useState('5');

  const [measuredValue, setMeasuredValue] = useState('');
  const [runDate, setRunDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadControls = async () => {
    try {
      const list = await labApi.listQcControls();
      setControls(list);
      if (list.length > 0 && !list.some((c) => c.id === selectedControlId)) {
        setSelectedControlId(list[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load QC controls');
    }
  };

  useEffect(() => {
    loadControls();
  }, []);

  useEffect(() => {
    if (!selectedControlId) {
      setEntries([]);
      return;
    }
    labApi
      .listQcEntries(selectedControlId)
      .then(setEntries)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load QC entries'));
  }, [selectedControlId]);

  const activeControl = controls.find((c) => c.id === selectedControlId) ?? null;

  const chartPoints = useMemo(
    () => computeLeveyJenningsPoints(entries.slice(-30), 680, 240, 48, 20),
    [entries],
  );

  const handleSaveControl = async () => {
    if (!testName.trim() || !parameterName.trim()) {
      setError('Test name and parameter name are required.');
      return;
    }
    const meanNum = Number(targetMean);
    const sdNum = Number(sd);
    if (!Number.isFinite(meanNum) || !Number.isFinite(sdNum) || sdNum <= 0) {
      setError('Target mean and positive SD are required.');
      return;
    }
    setError(null);
    try {
      const saved = await labApi.upsertQcControl({
        testName: testName.trim(),
        parameterName: parameterName.trim(),
        controlLevel: controlLevel.trim() || 'Normal',
        lotNumber: lotNumber.trim(),
        unit: unit.trim(),
        targetMean: meanNum,
        sd: sdNum,
      });
      setNewCtrlOpen(false);
      setTestName('');
      setParameterName('');
      setLotNumber('');
      await loadControls();
      setSelectedControlId(saved.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save QC control');
    }
  };

  const handleRecordRun = async () => {
    if (!activeControl) return;
    const val = Number(measuredValue);
    if (!measuredValue.trim() || !Number.isFinite(val)) {
      setError('Enter a numeric QC measured value.');
      return;
    }
    setError(null);
    try {
      await labApi.recordQcEntry({
        controlId: activeControl.id,
        measuredValue: val,
        runDate,
        note: note.trim(),
      });
      setMeasuredValue('');
      setNote('');
      const updated = await labApi.listQcEntries(activeControl.id);
      setEntries(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to log QC entry');
    }
  };

  const handlePrintOrExport = async (mode: 'print' | 'pdf') => {
    if (!activeControl) return;
    setError(null);
    try {
      const settings = await labApi.getSettings();
      const html = buildQcReportHtml(activeControl, entries, settings);
      if (mode === 'print') {
        await labApi.printHtml(html, { silent: false });
      } else {
        const res = await labApi.exportPdf(
          html,
          `${sanitizeFilename(`QC-${activeControl.testName}-${activeControl.parameterName}`)}.pdf`,
        );
        if (res.saved) setToast(`QC Report PDF saved to ${res.filePath}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to export QC report');
    }
  };

  const sdBandY = (z: number) => 120 - (z / 4) * 100;

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Internal QC Log</h1>
          <p className="text-xs text-slate-500">Levey-Jennings chart & Westgard 1-2s / 1-3s control tracking (NABL compliance)</p>
        </div>
        <div className="flex items-center gap-2">
          {activeControl && (
            <>
              <button
                onClick={() => handlePrintOrExport('print')}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
              >
                <Printer className="w-3.5 h-3.5" /> Print QC
              </button>
              <button
                onClick={() => handlePrintOrExport('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF
              </button>
            </>
          )}
          <button
            onClick={() => setNewCtrlOpen(true)}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Add QC Control
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{toast}</div>
      )}

      {controls.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Activity className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="font-semibold text-slate-700">No QC controls configured yet</div>
          <p className="text-xs text-slate-500">Add a control material (e.g. Glucose Level 1, Haemoglobin Control) to start Levey-Jennings tracking.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Control selector + quick log */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2">
              <div className="text-xs font-bold uppercase text-slate-400">QC Controls</div>
              <div className="space-y-1.5">
                {controls.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedControlId(c.id)}
                    className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                      c.id === selectedControlId
                        ? 'bg-blue-50 border-blue-200 text-blue-900'
                        : 'border-slate-100 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="font-bold">{c.testName} — {c.parameterName}</div>
                    <div className="text-[11px] text-slate-500">
                      {c.controlLevel} • Mean {c.targetMean} ± {c.sd} {c.unit}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {activeControl && (
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                <div className="text-xs font-bold uppercase text-slate-400">Log Daily QC Run</div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Measured ({activeControl.unit})</label>
                    <BufferedNumberInput
                      allowNegative
                      required
                      value={measuredValue}
                      ariaLabel="Measured QC value"
                      onValueChange={(_n, raw) => setMeasuredValue(raw)}
                      placeholder={String(activeControl.targetMean)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Run Date</label>
                    <input
                      type="date"
                      value={runDate}
                      onChange={(e) => setRunDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional remark / corrective action"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  onClick={handleRecordRun}
                  className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  Record QC Entry
                </button>
              </div>
            )}
          </div>

          {/* Levey-Jennings SVG Chart + Table */}
          <div className="lg:col-span-8 space-y-4">
            {activeControl && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <h2 className="font-bold text-slate-900 text-sm">
                      Levey-Jennings Chart: {activeControl.testName} ({activeControl.parameterName})
                    </h2>
                    <div className="text-xs text-slate-500">
                      Lot: {activeControl.lotNumber || '-'} • Mean: {activeControl.targetMean} • 1SD: {activeControl.sd} {activeControl.unit}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" /> In Control</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> 1-2s Warn</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> 1-3s Reject</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <svg viewBox="0 0 680 240" className="w-full h-60 border border-slate-100 rounded-lg bg-slate-50/40">
                    {[
                      { z: 3, label: '+3SD', color: '#dc2626', dash: '4 3' },
                      { z: 2, label: '+2SD', color: '#f59e0b', dash: '4 3' },
                      { z: 1, label: '+1SD', color: '#94a3b8', dash: '2 4' },
                      { z: 0, label: 'Mean', color: '#0f172a', dash: '' },
                      { z: -1, label: '-1SD', color: '#94a3b8', dash: '2 4' },
                      { z: -2, label: '-2SD', color: '#f59e0b', dash: '4 3' },
                      { z: -3, label: '-3SD', color: '#dc2626', dash: '4 3' },
                    ].map((band) => {
                      const y = sdBandY(band.z);
                      return (
                        <g key={band.z}>
                          <line x1={40} y1={y} x2={660} y2={y} stroke={band.color} strokeWidth={band.z === 0 ? 1.5 : 1} strokeDasharray={band.dash} />
                          <text x={6} y={y + 3} fontSize={10} fill={band.color} fontWeight={band.z === 0 ? 700 : 500}>
                            {band.label}
                          </text>
                        </g>
                      );
                    })}

                    {chartPoints.length > 1 && (
                      <polyline
                        fill="none"
                        stroke="#1e4fc2"
                        strokeWidth={2}
                        points={chartPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')}
                      />
                    )}

                    {chartPoints.map((pt) => {
                      const fill =
                        pt.entry.status === 'reject_3s'
                          ? '#dc2626'
                          : pt.entry.status === 'warning_2s'
                            ? '#f59e0b'
                            : '#16a34a';
                      return (
                        <circle key={pt.entry.id} cx={pt.x} cy={pt.y} r={5} fill={fill} stroke="#fff" strokeWidth={1.5}>
                          <title>{`${pt.entry.runDate}: ${pt.entry.measuredValue} ${activeControl.unit} (z=${pt.entry.zScore}, ${pt.entry.status})`}</title>
                        </circle>
                      );
                    })}
                  </svg>
                </div>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Measured</th>
                    <th className="py-2.5 px-4">Z-Score</th>
                    <th className="py-2.5 px-4">Westgard Flag</th>
                    <th className="py-2.5 px-4">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...entries].reverse().map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 px-4 text-slate-700">{e.runDate}</td>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{e.measuredValue} {activeControl?.unit}</td>
                      <td className="py-2.5 px-4 font-mono">{e.zScore.toFixed(2)} SD</td>
                      <td className="py-2.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            e.status === 'reject_3s'
                              ? 'bg-rose-50 text-rose-700'
                              : e.status === 'warning_2s'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {e.status === 'reject_3s' ? 'Reject (1-3s)' : e.status === 'warning_2s' ? 'Warning (1-2s)' : 'In Control'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-500">{e.note || '-'}</td>
                    </tr>
                  ))}
                  {entries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No QC runs logged for this control yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {newCtrlOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">New QC Control</h3>
              <button onClick={() => setNewCtrlOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="Test Name *" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input value={parameterName} onChange={(e) => setParameterName(e.target.value)} placeholder="Parameter *" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input value={controlLevel} onChange={(e) => setControlLevel(e.target.value)} placeholder="Control Level" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input value={lotNumber} onChange={(e) => setLotNumber(e.target.value)} placeholder="Lot Number" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <BufferedNumberInput allowNegative required value={targetMean} ariaLabel="Target Mean" onValueChange={(_n, raw) => setTargetMean(raw)} placeholder="Target Mean *" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <BufferedNumberInput min={0} required value={sd} ariaLabel="Target 1SD" onValueChange={(_n, raw) => setSd(raw)} placeholder="Target 1SD *" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit (e.g. mg/dL, g/dL)" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setNewCtrlOpen(false)} className="px-3.5 py-1.5 text-xs border border-slate-200 rounded-lg">Cancel</button>
              <button onClick={handleSaveControl} className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-semibold">Save Control</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
