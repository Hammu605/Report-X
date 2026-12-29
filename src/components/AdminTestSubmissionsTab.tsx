import { useEffect, useMemo, useState } from 'react';
import BufferedNumberInput from './BufferedNumberInput';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Globe2,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatCurrencyINR } from '../lib/format';
import {
  adminApproveTestSubmission,
  adminDeleteGlobalTest,
  adminListGlobalTests,
  adminListTestSubmissions,
  adminRejectTestSubmission,
} from '../lib/globalCatalogueService';
import type { GlobalTestCatalogueEntry, TestSubmissionRecord } from '../shared/types';

interface AdminTestSubmissionsTabProps {
  onCatalogueChanged?: () => void;
}

export default function AdminTestSubmissionsTab({ onCatalogueChanged }: AdminTestSubmissionsTabProps) {
  const [submissions, setSubmissions] = useState<TestSubmissionRecord[]>([]);
  const [globalEntries, setGlobalEntries] = useState<GlobalTestCatalogueEntry[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all' | 'published'>('pending');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [priceEdits, setPriceEdits] = useState<Record<string, { mrp: string; partnerPrice: string }>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [subs, globals] = await Promise.all([adminListTestSubmissions(), adminListGlobalTests()]);
      setSubmissions(subs);
      setGlobalEntries(globals);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load test submissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const pendingCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions],
  );

  const visibleSubmissions = useMemo(
    () => (filter === 'pending' ? submissions.filter((s) => s.status === 'pending') : submissions),
    [submissions, filter],
  );

  const handleApprove = async (sub: TestSubmissionRecord) => {
    setBusyId(sub.id);
    setError(null);
    setMessage(null);
    try {
      const edit = priceEdits[sub.id];
      const overrideBundle = edit
        ? {
            ...sub.testGroup,
            mrp: Math.max(0, Number(edit.mrp) || 0),
            partnerPrice: Math.max(0, Number(edit.partnerPrice) || 0),
          }
        : undefined;
      await adminApproveTestSubmission(sub, overrideBundle);
      setMessage(
        `Approved & Published "${sub.testGroup.name}" (${sub.code}) — sabhi Report-X members ke app par sync ho jayega!`,
      );
      await load();
      onCatalogueChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (sub: TestSubmissionRecord) => {
    setBusyId(sub.id);
    setError(null);
    setMessage(null);
    try {
      await adminRejectTestSubmission(
        sub.id,
        rejectReason[sub.id] || 'Needs corrections before global release.',
      );
      setMessage(`Marked "${sub.testGroup.name}" (${sub.code}) as rejected.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Rejection failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filter === 'pending' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Pending Review ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filter === 'all' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Submissions ({submissions.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('published')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filter === 'published' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Published Global Tests ({globalEntries.length})
          </button>
        </div>

        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Submissions
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{message}</div>
      )}

      {filter === 'published' ? (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2 text-xs font-bold uppercase text-slate-500">
            <Globe2 className="w-4 h-4 text-emerald-600" />
            <span>Active Global Test Catalogue (Synced to all Report-X members)</span>
          </div>
          <div className="divide-y divide-slate-100">
            {globalEntries.map((entry) => (
              <div key={entry.codeKey} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                      {entry.code}
                    </span>
                    <span className="font-semibold text-sm text-slate-900">{entry.testGroup.name}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {entry.testGroup.category}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {entry.testGroup.parameters.length} params • MRP {formatCurrencyINR(entry.testGroup.mrp)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Published {new Date(entry.updatedAtIso).toLocaleString('en-IN')}
                    {entry.contributorEmail ? ` • Contributed by ${entry.contributorEmail}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyId === entry.codeKey}
                  onClick={async () => {
                    setBusyId(entry.codeKey);
                    try {
                      await adminDeleteGlobalTest(entry.codeKey);
                      setMessage(`Removed ${entry.code} from global catalogue feed.`);
                      await load();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : 'Delete failed');
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove Global
                </button>
              </div>
            ))}
            {globalEntries.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                No global test additions published yet.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleSubmissions.map((sub) => {
            const isExpanded = expandedId === sub.id;
            const grp = sub.testGroup;
            const edit = priceEdits[sub.id] ?? {
              mrp: String(grp.mrp),
              partnerPrice: String(grp.partnerPrice),
            };
            const busy = busyId === sub.id;
            return (
              <div key={sub.id} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                        {sub.code}
                      </span>
                      <span className="font-bold text-sm text-slate-900">{grp.name}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          sub.submittedAction === 'new'
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {sub.submittedAction === 'new' ? 'New Test' : 'Update / Edit'}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          sub.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : sub.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {sub.status.toUpperCase()}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      From <strong className="text-slate-700">{sub.submittedByEmail}</strong> • Category:{' '}
                      <strong>{grp.category || 'General'}</strong> • Sample: <strong>{grp.sampleType}</strong> •{' '}
                      <strong>{grp.reportType === 'PLAIN_TEXT' ? 'Plain Text' : `${grp.parameters.length} Parameters`}</strong>
                    </div>
                    {sub.changeNote && (
                      <div className="text-xs text-blue-700 bg-blue-50/70 px-2.5 py-1 rounded border border-blue-100 inline-block">
                        Note: {sub.changeNote}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400">
                      Submitted {new Date(sub.createdAtIso).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : sub.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                    >
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      {isExpanded ? 'Hide Details' : 'Inspect Test'}
                    </button>
                    {sub.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApprove(sub)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {busy ? 'Publishing...' : 'Approve & Publish to All'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReject(sub)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium disabled:opacity-60"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    {sub.status === 'pending' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-3 rounded-lg border border-slate-200">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Approved Default MRP (₹)
                          </label>
                          <BufferedNumberInput
                            min={0}
                            required
                            value={edit.mrp}
                            ariaLabel="Approved MRP"
                            onValueChange={(_n, raw) =>
                              setPriceEdits((p) => ({
                                ...p,
                                [sub.id]: { ...edit, mrp: raw },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Approved Partner Price (₹)
                          </label>
                          <BufferedNumberInput
                            min={0}
                            value={edit.partnerPrice}
                            ariaLabel="Approved Partner Price"
                            onValueChange={(_n, raw) =>
                              setPriceEdits((p) => ({
                                ...p,
                                [sub.id]: { ...edit, partnerPrice: raw },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Rejection Note (if rejecting)
                          </label>
                          <input
                            value={rejectReason[sub.id] ?? ''}
                            onChange={(e) =>
                              setRejectReason((r) => ({ ...r, [sub.id]: e.target.value }))
                            }
                            placeholder="Optional reason..."
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded text-xs"
                          />
                        </div>
                      </div>
                    )}

                    {grp.reportType === 'PLAIN_TEXT' ? (
                      <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs whitespace-pre-wrap text-slate-700">
                        {grp.defaultPlainText || 'No narrative text'}
                      </div>
                    ) : (
                      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                              <th className="py-2 px-3">Code</th>
                              <th className="py-2 px-3">Parameter</th>
                              <th className="py-2 px-3">Unit</th>
                              <th className="py-2 px-3">Type</th>
                              <th className="py-2 px-3">Formula</th>
                              <th className="py-2 px-3">Reference Ranges</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {grp.parameters.map((p) => (
                              <tr key={p.code + p.name}>
                                <td className="py-2 px-3 font-mono text-blue-700">{p.code}</td>
                                <td className="py-2 px-3 font-medium text-slate-800">
                                  {p.sectionHeading ? (
                                    <span className="block text-[10px] uppercase text-slate-400">
                                      {p.sectionHeading}
                                    </span>
                                  ) : null}
                                  {p.name}
                                </td>
                                <td className="py-2 px-3 text-slate-600">{p.unit || '-'}</td>
                                <td className="py-2 px-3 text-slate-600">{p.inputType}</td>
                                <td className="py-2 px-3 font-mono text-slate-500">{p.formula || '-'}</td>
                                <td className="py-2 px-3 text-slate-600 space-y-0.5">
                                  {(p.ranges ?? []).map((r, ri) => (
                                    <div key={ri}>
                                      <span className="font-semibold">{r.gender}</span>:{' '}
                                      {r.displayText || `${r.low ?? ''} - ${r.high ?? ''}`}
                                    </div>
                                  ))}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {!loading && visibleSubmissions.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">
              <FlaskConical className="w-7 h-7 mx-auto mb-2 text-slate-300" />
              No {filter === 'pending' ? 'pending ' : ''}test submissions yet. Submissions from{' '}
              <code>manjeetdhiman840@gmail.com</code> will appear here for review.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
