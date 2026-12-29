import { useEffect, useState, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  MessageSquarePlus,
  Printer,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import PrintPreviewModal from '../components/PrintPreviewModal';
import RecentComboboxInput from '../components/RecentComboboxInput';
import RichTextEditor from '../components/RichTextEditor';
import { EditableCombobox } from '../components/EditableCombobox';
import { PreviousValueBadge } from '../components/PreviousValueBadge';
import { sanitizeRichHtml } from '../shared/templates/helpers';
import { labApi } from '../lib/api';
import { applyDerivedAndFlags, computeFillProgress, DEFAULT_MARK_ALL_COMPLETE } from '../lib/clinicalHelpers';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatDateTimeShort, isoToLocalDateTimeInput, localInputToIsoString } from '../lib/format';
import { validateDlcSum } from '../shared/calculations';
import type { LabSettings, PreviousParamValue, VisitDetail, VisitTestDetail } from '../shared/types';

interface FillReportPageProps {
  visitId: string;
  onBack: () => void;
}

export default function FillReportPage({ visitId, onBack }: FillReportPageProps) {
  const [detail, setDetail] = useState<VisitDetail | null>(null);
  const [settings, setSettings] = useState<LabSettings | null>(null);
  const [tests, setTests] = useState<VisitTestDetail[]>([]);
  const [plainTextByTest, setPlainTextByTest] = useState<Record<string, string>>({});
  const [modifiedPlainTextIds, setModifiedPlainTextIds] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [noteOpen, setNoteOpen] = useState<Record<string, boolean>>({});
  const [markAllComplete, setMarkAllComplete] = useState(DEFAULT_MARK_ALL_COMPLETE);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reportedAtInput, setReportedAtInput] = useState('');
  const [recentRemarks, setRecentRemarks] = useState<string[]>([]);
  const [togglingPageBreakId, setTogglingPageBreakId] = useState<string | null>(null);
  const [singlePreviewId, setSinglePreviewId] = useState<string | null>(null);
  const [prevResultsByParam, setPrevResultsByParam] = useState<Record<string, PreviousParamValue[]>>({});
  const [error, setError] = useState<string | null>(null);

  const syncFromVisit = (visit: VisitDetail) => {
    setDetail(visit);
    setTests(visit.visitTests.map((vt) => applyDerivedAndFlags(vt)));
    const pt: Record<string, string> = {};
    visit.visitTests.forEach((vt) => {
      pt[vt.id] = vt.plainTextContent ?? '';
    });
    setPlainTextByTest(pt);
    setModifiedPlainTextIds({});
    const firstCompletedAt = visit.visitTests.find((vt) => vt.completedAt)?.completedAt ?? '';
    setReportedAtInput(isoToLocalDateTimeInput(firstCompletedAt || visit.visitDate));
  };

  useEffect(() => {
    Promise.all([
      labApi.getPatientDetail(visitId),
      labApi.getSettings(),
      labApi.listRecentHistory('remarks'),
    ]).then(([d, s, recRemarks]) => {
      syncFromVisit(d);
      setSettings(s);
      setRecentRemarks(recRemarks);
      labApi
        .getPatientPreviousResults(d.patientId, d.id)
        .then(setPrevResultsByParam)
        .catch(() => undefined);
      const exp: Record<string, boolean> = {};
      d.visitTests.forEach((vt) => {
        exp[vt.id] = true;
      });
      setExpanded(exp);
    });
  }, [visitId]);

  if (!detail || !settings) {
    return <div className="p-8 text-sm text-slate-400">Loading report entry...</div>;
  }

  const p = detail.patientSnapshot;
  const initials = p.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase() ?? '')
    .join('');

  const paramProgress = computeFillProgress(tests.filter((vt) => vt.reportType !== 'PLAIN_TEXT'));
  const narrativeTests = tests.filter((vt) => vt.reportType === 'PLAIN_TEXT');
  const narrativeFilled = narrativeTests.filter(
    (vt) =>
      (vt.status === 'completed' || Boolean(modifiedPlainTextIds[vt.id])) &&
      (plainTextByTest[vt.id] ?? vt.plainTextContent ?? '').trim() !== '',
  ).length;
  const progressTotal = paramProgress.total + narrativeTests.length;
  const progressFilled = paramProgress.filled + narrativeFilled;
  const progress = {
    filled: progressFilled,
    total: progressTotal,
    percent: progressTotal === 0 ? 0 : Math.round((progressFilled / progressTotal) * 100),
  };

  const isNarrativeFilled = (vt: VisitTestDetail): boolean =>
    vt.reportType === 'PLAIN_TEXT' &&
    (plainTextByTest[vt.id] ?? vt.plainTextContent ?? '').trim().length > 0;

  const updateValue = (visitTestId: string, resultId: string, value: string) => {
    setDirty(true);
    setTests((prev) =>
      prev.map((vt) => {
        if (vt.id !== visitTestId) return vt;
        const patched: VisitTestDetail = {
          ...vt,
          results: vt.results.map((r) => (r.id === resultId ? { ...r, value } : r)),
        };
        return applyDerivedAndFlags(patched);
      }),
    );
  };

  const updateNote = (visitTestId: string, resultId: string, note: string) => {
    setDirty(true);
    setTests((prev) =>
      prev.map((vt) =>
        vt.id !== visitTestId
          ? vt
          : { ...vt, results: vt.results.map((r) => (r.id === resultId ? { ...r, note } : r)) },
      ),
    );
  };

  const updateUnit = (visitTestId: string, resultId: string, unit: string) => {
    setDirty(true);
    setTests((prev) =>
      prev.map((vt) =>
        vt.id !== visitTestId
          ? vt
          : { ...vt, results: vt.results.map((r) => (r.id === resultId ? { ...r, unit } : r)) },
      ),
    );
  };

  const updateRefDisplay = (visitTestId: string, resultId: string, refDisplay: string) => {
    setDirty(true);
    setTests((prev) =>
      prev.map((vt) => {
        if (vt.id !== visitTestId) return vt;
        const matchRange = refDisplay.match(/^\s*(-?\d+(?:\.\d+)?)\s*[-–to]+\s*(-?\d+(?:\.\d+)?)\s*$/i);
        const patched: VisitTestDetail = {
          ...vt,
          results: vt.results.map((r) =>
            r.id === resultId
              ? {
                  ...r,
                  refDisplay,
                  ...(matchRange
                    ? { refLow: Number(matchRange[1]), refHigh: Number(matchRange[2]) }
                    : {}),
                }
              : r,
          ),
        };
        return applyDerivedAndFlags(patched);
      }),
    );
  };

  const updateRemarks = (visitTestId: string, remarks: string) => {
    setDirty(true);
    setTests((prev) => prev.map((vt) => (vt.id === visitTestId ? { ...vt, remarks } : vt)));
  };

  const updatePlainText = (visitTestId: string, content: string) => {
    setDirty(true);
    setPlainTextByTest((prev) => ({ ...prev, [visitTestId]: content }));
    setModifiedPlainTextIds((prev) => ({ ...prev, [visitTestId]: true }));
    setTests((prev) =>
      prev.map((vt) => (vt.id === visitTestId ? { ...vt, plainTextContent: content } : vt)),
    );
  };

  const handleTogglePageBreak = async (vt: VisitTestDetail) => {
    setTogglingPageBreakId(vt.id);
    setError(null);
    try {
      const updated = await labApi.updateVisitTestPageBreak(detail.id, vt.id, !vt.startOnNewPage);
      setDetail(updated);
      setTests((prev) =>
        updated.visitTests.map((serverVt) => {
          const localVt = prev.find((x) => x.id === serverVt.id);
          if (!localVt) return applyDerivedAndFlags(serverVt);
          return {
            ...serverVt,
            remarks: localVt.remarks,
            plainTextContent: localVt.plainTextContent,
            results: localVt.results,
          };
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update page break setting');
    } finally {
      setTogglingPageBreakId(null);
    }
  };

  const handleSaveAll = async (
    forceComplete: boolean = markAllComplete,
    explicitCompleteIds: string[] = [],
  ): Promise<VisitDetail> => {
    setSaving(true);
    setError(null);
    try {
      const normalizedReportedAt = reportedAtInput.trim()
        ? localInputToIsoString(reportedAtInput)
        : undefined;
      if (reportedAtInput.trim() && Number.isNaN(new Date(reportedAtInput).getTime())) {
        setError('Please enter a valid Reported on date & time.');
        return detail;
      }
      const unlocked = tests.filter((vt) => !vt.approved);
      if (unlocked.length === 0) {
        const existingReported = detail.visitTests.find((vt) => vt.completedAt)?.completedAt ?? '';
        if (normalizedReportedAt && normalizedReportedAt !== existingReported) {
          const updated = await labApi.updateVisitDetails(detail.id, { completedAt: normalizedReportedAt });
          syncFromVisit(updated);
          setDirty(false);
          scheduleBackgroundSync();
          return updated;
        }
        return detail;
      }
      const updates = unlocked.map((vt) => {
        const plainTextContent =
          vt.reportType === 'PLAIN_TEXT'
            ? (plainTextByTest[vt.id] ?? vt.plainTextContent ?? '')
            : undefined;
        const shouldCompleteNarrative =
          vt.reportType === 'PLAIN_TEXT' &&
          (plainTextContent ?? '').trim().length > 0 &&
          (Boolean(modifiedPlainTextIds[vt.id]) || explicitCompleteIds.includes(vt.id));
        return {
          visitTestId: vt.id,
          remarks: vt.remarks,
          ...(vt.reportType === 'PLAIN_TEXT' ? { plainTextContent } : {}),
          ...(shouldCompleteNarrative ? { status: 'completed' as const } : {}),
          results: vt.results.map((r) => ({
            resultId: r.id,
            value: r.value,
            note: r.note,
            unit: r.unit,
            refDisplay: r.refDisplay,
          })),
        };
      });
      const saved = await labApi.saveVisitResults(detail.id, updates, forceComplete, normalizedReportedAt);
      syncFromVisit(saved);
      setDirty(false);
      labApi.listRecentHistory('remarks').then(setRecentRemarks).catch(() => undefined);
      scheduleBackgroundSync();
      return saved;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save report values');
      throw e;
    } finally {
      setSaving(false);
    }
  };

  const handleApproveAll = async () => {
    setSaving(true);
    setError(null);
    try {
      await handleSaveAll(false);
      const approved = await labApi.approveVisitTests(detail.id);
      syncFromVisit(approved);
      setDirty(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUnapproveTest = async (visitTestId: string) => {
    setSaving(true);
    setError(null);
    try {
      const updated = await labApi.unapproveVisitTest(detail.id, visitTestId);
      syncFromVisit(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to unapprove test');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-fill-report-root className="max-w-5xl mx-auto pb-8 space-y-4">
      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {/* Patient Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center text-sm">
            {initials || 'P'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900">{p.title} {p.fullName}</span>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">#{p.uid}</span>
            </div>
            <div className="text-xs text-slate-500">
              {p.age} {p.ageUnit} • {p.gender} • {detail.refererName} • Registered {formatDateTimeShort(detail.visitDate)}
            </div>
          </div>
        </div>

        <div className="w-48">
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${progress.percent}%` }} />
          </div>
          <div className="text-[11px] text-slate-500 text-right mt-1">
            {progress.filled} of {progress.total} values
          </div>
        </div>
      </div>

      {/* Expandable Test Cards */}
      {tests.map((vt, idx) => {
        const isOpen = Boolean(expanded[vt.id]);
        const valuesById: Record<string, string> = {};
        vt.results.forEach((r) => {
          valuesById[r.id] = r.value;
        });
        const dlcCheck = validateDlcSum(
          vt.results.map((r) => ({ id: r.id, code: r.parameterCode, name: r.parameterName })),
          valuesById,
        );

        let lastHeading = '';
        return (
          <div key={vt.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 flex items-center justify-between gap-3 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{vt.groupCode}</span>
                <span className="font-semibold text-slate-900">{vt.groupName}</span>
                {vt.reportType === 'PLAIN_TEXT' && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                    Narrative
                  </span>
                )}
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    vt.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {vt.status === 'completed' ? 'Complete' : 'Pending'}
                </span>
                {vt.approved && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                    <ShieldCheck className="w-3 h-3" /> Signed by {vt.approvedBy || 'Admin'}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {idx > 0 && (
                  <label
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      vt.startOnNewPage
                        ? 'border-blue-200 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    } ${saving || togglingPageBreakId === vt.id ? 'opacity-60 pointer-events-none' : ''}`}
                    title="Start this test on a new page when printing"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(vt.startOnNewPage)}
                      disabled={saving || togglingPageBreakId === vt.id}
                      onChange={() => handleTogglePageBreak(vt)}
                      className="rounded border-slate-300"
                    />
                    <span>{togglingPageBreakId === vt.id ? 'Updating...' : 'Start on new page'}</span>
                  </label>
                )}
                {vt.approved ? (
                  <button
                    onClick={() => handleUnapproveTest(vt.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium hover:bg-amber-100"
                  >
                    <Unlock className="w-3 h-3" /> Unapprove to Edit
                  </button>
                ) : vt.status === 'completed' || isNarrativeFilled(vt) ? (
                  <button
                    onClick={async () => {
                      try {
                        await handleSaveAll(false, [vt.id]);
                        const updated = await labApi.approveVisitTests(detail.id, [vt.id]);
                        syncFromVisit(updated);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Approval failed');
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-medium hover:bg-emerald-100"
                  >
                    <CheckCircle2 className="w-3 h-3" /> Approve Test
                  </button>
                ) : null}
                <button
                  onClick={async () => {
                    await handleSaveAll(false);
                    setSinglePreviewId(vt.id);
                  }}
                  className="text-xs font-medium text-blue-600 hover:underline inline-flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Open single report
                </button>
                <button
                  onClick={() => setExpanded((e) => ({ ...e, [vt.id]: !e[vt.id] }))}
                  className="text-slate-400 hover:text-slate-700"
                >
                  {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isOpen && (
              <div className="p-4 space-y-3">
                {vt.approved && (
                  <div className="px-3.5 py-2 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>This test report is signed & locked. Click <strong>Unapprove to Edit</strong> to modify values.</span>
                  </div>
                )}
                {vt.reportType === 'PLAIN_TEXT' ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-medium text-slate-700">
                        Narrative / Plain Text Report
                      </label>
                      <span className="text-[11px] text-slate-500">
                        Word-style editor (Bold, Lists, Alignment &amp; Tables)
                      </span>
                    </div>
                    <RichTextEditor
                      value={plainTextByTest[vt.id] ?? vt.plainTextContent ?? ''}
                      disabled={vt.approved}
                      onChange={(html) => updatePlainText(vt.id, html)}
                      placeholder="Enter narrative findings, culture & sensitivity report, or descriptive interpretation..."
                      minHeightPx={180}
                      ariaLabel="Narrative report editor"
                    />
                  </div>
                ) : (
                  <>
                    {dlcCheck.active && !dlcCheck.valid && (
                      <div className="px-3.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Differential Leucocyte Count (DLC) total is <strong>{dlcCheck.sum}%</strong> (expected 100%).</span>
                      </div>
                    )}

                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 border-b border-slate-100">
                          <th className="pb-2 w-[36%]">Test Name</th>
                          <th className="pb-2 w-[28%]">Value</th>
                          <th className="pb-2 w-[12%]">Unit</th>
                          <th className="pb-2 w-[18%]">Reference</th>
                          <th className="pb-2 w-[6%]"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {vt.results.map((r) => {
                          const showHeading = r.sectionHeading && r.sectionHeading !== lastHeading;
                          if (showHeading) lastHeading = r.sectionHeading;
                          const isDerived = Boolean(r.formula?.trim());

                          return (
                            <FragmentRow
                              key={r.id}
                              heading={showHeading ? r.sectionHeading : undefined}
                              result={r}
                              isDerived={isDerived}
                              locked={vt.approved}
                              prevHistory={prevResultsByParam[r.parameterId]}
                              noteOpen={Boolean(noteOpen[r.id] || r.note)}
                              onToggleNote={() => setNoteOpen((n) => ({ ...n, [r.id]: !n[r.id] }))}
                              onChangeValue={(val) => updateValue(vt.id, r.id, val)}
                              onChangeNote={(note) => updateNote(vt.id, r.id, note)}
                              onChangeUnit={(u) => updateUnit(vt.id, r.id, u)}
                              onChangeRefDisplay={(rf) => updateRefDisplay(vt.id, r.id, rf)}
                            />
                          );
                        })}
                      </tbody>
                    </table>
                  </>
                )}

                <div className="pt-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Remarks / Impression</label>
                  <RecentComboboxInput
                    value={vt.remarks}
                    disabled={vt.approved}
                    onChange={(val) => updateRemarks(vt.id, val)}
                    recentItems={recentRemarks}
                    recentHeading="Recent Remarks (Max 10)"
                    placeholder="Optional clinical remarks or pathologist impression..."
                    size="sm"
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Bottom Sticky Action Bar */}
      <div className="sticky bottom-0 bg-white border border-slate-200 rounded-xl shadow-md px-5 py-3 flex flex-wrap items-center justify-between gap-4 z-30">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={markAllComplete}
              onChange={(e) => setMarkAllComplete(e.target.checked)}
              className="rounded border-slate-300"
            />
            Mark all reports complete
          </label>
          <label className="flex items-center gap-1.5 font-medium text-slate-700">
            <span className="text-slate-500">Reported on:</span>
            <input
              type="datetime-local"
              value={reportedAtInput}
              onChange={(e) => {
                setReportedAtInput(e.target.value);
                setDirty(true);
              }}
              className="px-2 py-1 border border-slate-200 rounded-md text-xs bg-white"
            />
          </label>
          <span className="text-slate-400">• {dirty ? 'Unsaved changes' : 'All changes saved'}</span>
        </div>

        <div className="flex items-center gap-2.5">
          {tests.some((t) => !t.approved && (t.status === 'completed' || isNarrativeFilled(t))) && (
            <button
              onClick={handleApproveAll}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Approve All Completed
            </button>
          )}
          <button
            onClick={async () => {
              await handleSaveAll();
              onBack();
            }}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
          >
            Save & Back
          </button>
          <button
            onClick={() => handleSaveAll()}
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm"
          >
            {saving ? 'Saving...' : 'Save all'}
          </button>
        </div>
      </div>

      {singlePreviewId && (
        <PrintPreviewModal
          open={true}
          onClose={() => setSinglePreviewId(null)}
          kind="report"
          detail={detail}
          settings={settings}
          singleTestId={singlePreviewId}
          onSettingsChange={(next) => setSettings(next)}
        />
      )}
    </div>
  );
}

function moveResultFocus(current: HTMLInputElement | HTMLSelectElement, delta: 1 | -1): void {
  const scope = current.closest('[data-fill-report-root]') ?? document;
  const inputs = Array.from(
    scope.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-result-input="true"]:not([disabled])'),
  );
  const idx = inputs.indexOf(current);
  if (idx < 0) return;
  const next = inputs[idx + delta];
  if (!next) return;
  next.focus();
  if (next instanceof HTMLInputElement) {
    next.select();
  }
}

function handleResultInputKeyDown(
  e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
  isSelect: boolean,
): void {
  if (e.key === 'Enter') {
    e.preventDefault();
    moveResultFocus(e.currentTarget, 1);
    return;
  }
  if (!isSelect && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault();
    moveResultFocus(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1);
  }
}

function FragmentRow({
  heading,
  result: r,
  isDerived,
  locked,
  prevHistory,
  noteOpen,
  onToggleNote,
  onChangeValue,
  onChangeNote,
  onChangeUnit,
  onChangeRefDisplay,
}: {
  heading?: string;
  result: VisitTestDetail['results'][number];
  isDerived: boolean;
  locked: boolean;
  prevHistory?: PreviousParamValue[];
  noteOpen: boolean;
  onToggleNote: () => void;
  onChangeValue: (v: string) => void;
  onChangeNote: (n: string) => void;
  onChangeUnit: (u: string) => void;
  onChangeRefDisplay: (rf: string) => void;
}) {
  if (r.isSectionLabel) {
    return (
      <>
        {heading && (
          <tr>
            <td colSpan={5} className="pt-4 pb-1.5 text-xs font-bold underline text-slate-800">
              {heading}
            </td>
          </tr>
        )}
        <tr className="bg-slate-50/70">
          <td colSpan={5} className="py-2 px-2 text-xs font-bold underline text-slate-800 tracking-wide">
            {r.parameterName}
          </td>
        </tr>
      </>
    );
  }
  const interpSafe = r.interpretationHtml?.trim() ? sanitizeRichHtml(r.interpretationHtml) : '';
  return (
    <>
      {heading && (
        <tr>
          <td colSpan={5} className="pt-4 pb-1.5 text-xs font-bold underline text-slate-800">
            {heading}
          </td>
        </tr>
      )}
      <tr>
        <td className="py-2.5 pr-3 text-slate-800 font-medium">
          {r.parameterName}
          {isDerived && <span className="ml-1.5 text-[10px] text-slate-400">(auto)</span>}
          {interpSafe && (
            <div
              className="mt-1 text-[10px] text-slate-500 font-normal leading-snug bg-slate-50 border-l-2 border-slate-300 px-2 py-0.5 rounded-r"
              dangerouslySetInnerHTML={{ __html: interpSafe }}
            />
          )}
        </td>
        <td className="py-2 pr-3">
          <div className="flex items-center gap-2">
            {r.inputType === 'select' && r.options.length > 0 ? (
              <EditableCombobox
                value={r.value}
                disabled={locked}
                dataResultInput={!locked ? 'true' : undefined}
                ariaLabel={r.parameterName}
                placeholder="Select or type..."
                options={r.options}
                onKeyDown={(e) => handleResultInputKeyDown(e, true)}
                onChange={onChangeValue}
                className="w-full"
              />
            ) : (
              <input
                value={r.value}
                readOnly={isDerived || locked}
                data-result-input={!isDerived && !locked ? 'true' : undefined}
                onKeyDown={(e) => handleResultInputKeyDown(e, false)}
                onChange={(e) => onChangeValue(e.target.value)}
                placeholder={isDerived ? 'Calculated' : 'Enter value'}
                className={`w-full px-3 py-2 border rounded-lg text-sm ${
                  isDerived || locked
                    ? 'bg-slate-50 border-slate-200 text-slate-600'
                    : r.flag === 'high'
                      ? 'border-rose-300 bg-rose-50/40 font-semibold'
                      : r.flag === 'low'
                        ? 'border-blue-300 bg-blue-50/40 font-semibold'
                        : 'border-slate-200'
                }`}
              />
            )}
            {r.flag !== 'normal' && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                  r.flag === 'high' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'
                }`}
              >
                {r.flag}
              </span>
            )}
          </div>
          <PreviousValueBadge
            history={prevHistory}
            locked={locked}
            isDerived={isDerived}
            onUseValue={onChangeValue}
          />
          {noteOpen && (
            <input
              value={r.note}
              disabled={locked}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder="Parameter note..."
              className="mt-1.5 w-full px-2.5 py-1 border border-slate-200 rounded text-xs disabled:bg-slate-50"
            />
          )}
        </td>
        <td className="py-2 pr-2">
          <input
            value={r.unit}
            disabled={locked}
            onChange={(e) => onChangeUnit(e.target.value)}
            placeholder="Unit"
            className="w-full px-2 py-1.5 border border-slate-200 rounded-md text-xs text-slate-600 bg-white disabled:bg-slate-50"
          />
        </td>
        <td className="py-2 pr-2">
          <input
            value={r.refDisplay}
            disabled={locked}
            onChange={(e) => onChangeRefDisplay(e.target.value)}
            placeholder="Reference"
            className="w-full px-2 py-1.5 border border-slate-200 rounded-md text-xs text-slate-600 bg-white disabled:bg-slate-50"
          />
        </td>
        <td className="py-2.5 text-right">
          <button
            type="button"
            onClick={onToggleNote}
            title="Add parameter note"
            className="p-1.5 text-slate-400 hover:text-blue-600 rounded"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
        </td>
      </tr>
    </>
  );
}
