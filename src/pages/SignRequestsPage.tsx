import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Eye, FileSignature, Search, ShieldCheck, Unlock } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatDateTimeShort } from '../lib/format';
import type { SignRequestRow } from '../shared/types';

export type SignRequestFilter = 'pending' | 'signed' | 'all';

interface SignRequestsPageProps {
  onOpenPatient: (visitId: string) => void;
  onOpenFillReport: (visitId: string) => void;
}

const FILTER_TABS: ReadonlyArray<[SignRequestFilter, string]> = [
  ['pending', 'Pending'],
  ['signed', 'Signed'],
  ['all', 'All'],
];

export default function SignRequestsPage({ onOpenPatient, onOpenFillReport }: SignRequestsPageProps) {
  const [filter, setFilter] = useState<SignRequestFilter>('pending');
  const [rows, setRows] = useState<SignRequestRow[]>([]);
  const [search, setSearch] = useState('');
  const [approverName, setApproverName] = useState('Dr. Admin');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    labApi
      .getSettings()
      .then((s) => {
        const name = s.doctorName?.trim();
        if (name) setApproverName(name);
      })
      .catch(() => {
        // Fallback to default approver label if settings cannot be read
      });
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await labApi.listSignRequests(filter);
      setRows(data);
      setSelected({});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load sign requests');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.patientName, r.uid, r.invoiceNo, r.groupCode, r.groupName, r.doctorName, r.approvedBy]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [rows, search]);

  const pendingRows = useMemo(() => filteredRows.filter((r) => !r.approved), [filteredRows]);

  const selectedPendingRows = useMemo(
    () => pendingRows.filter((r) => selected[r.visitTestId]),
    [pendingRows, selected],
  );

  const allPendingChecked =
    pendingRows.length > 0 && selectedPendingRows.length === pendingRows.length;

  const toggleAllPending = () => {
    if (allPendingChecked) {
      setSelected({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const r of pendingRows) next[r.visitTestId] = true;
    setSelected(next);
  };

  const handleSignSelected = async () => {
    if (selectedPendingRows.length === 0) return;
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      const byVisit = new Map<string, string[]>();
      for (const r of selectedPendingRows) {
        const list = byVisit.get(r.visitId) ?? [];
        list.push(r.visitTestId);
        byVisit.set(r.visitId, list);
      }
      await Promise.all(
        Array.from(byVisit.entries()).map(([visitId, visitTestIds]) =>
          labApi.approveVisitTests(visitId, visitTestIds, approverName),
        ),
      );
      const count = selectedPendingRows.length;
      setToast(`Approved & signed ${count} report${count === 1 ? '' : 's'}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk sign-off failed');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveRow = async (row: SignRequestRow) => {
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      await labApi.approveVisitTests(row.visitId, [row.visitTestId], approverName);
      setToast(`Approved & signed ${row.groupCode} for ${row.patientName}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockRow = async (row: SignRequestRow) => {
    setBusy(true);
    setError(null);
    setToast(null);
    try {
      await labApi.unapproveVisitTest(row.visitId, row.visitTestId);
      setToast(`Unlocked ${row.groupCode} for ${row.patientName}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to unlock report');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sign requests</h1>
          <p className="text-xs text-slate-500">
            Review completed test reports, verify results, and apply pathologist sign-off
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedPendingRows.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleSignSelected}
              className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-sm transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Sign Selected ({selectedPendingRows.length})
            </button>
          )}

          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            {FILTER_TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  filter === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search & Approver Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient, UID, invoice, test code/name, or doctor..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="approver-name" className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Approver Name
          </label>
          <input
            id="approver-name"
            value={approverName}
            onChange={(e) => setApproverName(e.target.value)}
            placeholder="Dr. Admin"
            title="Prefilled from Lab Settings signatory"
            className="w-44 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 text-slate-800"
          />
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex justify-between items-center">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex justify-between items-center">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Sign Requests Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4 w-8">
                  <input
                    type="checkbox"
                    checked={allPendingChecked}
                    disabled={pendingRows.length === 0}
                    onChange={toggleAllPending}
                    aria-label="Select all pending sign requests"
                  />
                </th>
                <th className="py-3 px-4">Patient / UID</th>
                <th className="py-3 px-4">Test</th>
                <th className="py-3 px-4">Doctor</th>
                <th className="py-3 px-4">Timeline</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    Loading sign requests...
                  </td>
                </tr>
              )}

              {!loading &&
                filteredRows.map((row) => (
                  <tr key={row.visitTestId} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      {!row.approved && (
                        <input
                          type="checkbox"
                          checked={Boolean(selected[row.visitTestId])}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [row.visitTestId]: e.target.checked,
                            }))
                          }
                          aria-label={`Select ${row.groupCode} for ${row.patientName}`}
                        />
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{row.patientName}</div>
                      <div className="text-xs text-slate-400">
                        <span className="text-blue-600 font-medium">#{row.uid}</span> • {row.ageGender} •{' '}
                        {row.invoiceNo}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                          {row.groupCode}
                        </span>
                        <span className="text-xs font-medium text-slate-800">{row.groupName}</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-xs text-slate-600">{row.doctorName || 'SELF'}</td>

                    <td className="py-3 px-4 text-xs text-slate-500">
                      <div>Completed: {formatDateTimeShort(row.completedAt)}</div>
                      {row.approved && (
                        <div className="text-indigo-700 font-medium mt-0.5">
                          Signed by {row.approvedBy || 'Admin'} • {formatDateTimeShort(row.approvedAt)}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      {row.approved ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                          <ShieldCheck className="w-3 h-3" /> Signed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700">
                          <FileSignature className="w-3 h-3" /> Sign Pending
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!row.approved ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleApproveRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve & Sign
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUnlockRow(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-60 text-amber-700 text-xs font-medium transition-colors"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            Unlock
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenFillReport(row.visitId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Results
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenPatient(row.visitId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Visit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    {search.trim()
                      ? 'No sign requests match your search.'
                      : filter === 'pending'
                        ? 'All completed reports are signed.'
                        : 'No sign requests found.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
