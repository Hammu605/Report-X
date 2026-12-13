import { useEffect, useMemo, useState } from 'react';
import { Columns3, Download, Edit3, Eye, MessageCircle, Printer } from 'lucide-react';
import BatchWhatsAppModal from '../components/BatchWhatsAppModal';
import CustomizeColumnsModal, {
  type ColumnOption,
  loadSavedColumnKeys,
  saveColumnKeys,
} from '../components/CustomizeColumnsModal';
import PrintPreviewModal from '../components/PrintPreviewModal';
import { labApi } from '../lib/api';
import { formatCurrencyINR, formatDateShort } from '../lib/format';
import { sanitizeFilename } from '../shared/calculations';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type { LabSettings, VisitDetail, VisitListRow } from '../shared/types';

export type ReportsFilter = 'pending' | 'completed' | 'sign_pending' | 'all';

interface ReportsQueuePageProps {
  onOpenVisit: (visitId: string) => void;
  onFillReport: (visitId: string) => void;
  filter?: ReportsFilter;
  onFilterChange?: (next: ReportsFilter) => void;
}

const REPORTS_COLUMNS_STORAGE_KEY = 'reportx.reports.columns';

const REPORTS_COLUMNS: ColumnOption[] = [
  { key: 'uid', label: 'Patient ID', required: true },
  { key: 'patient', label: 'Patient' },
  { key: 'invoiceNo', label: 'Invoice' },
  { key: 'visitDate', label: 'Visit Date' },
  { key: 'tests', label: 'Tests' },
  { key: 'approval', label: 'Approval' },
  { key: 'billing', label: 'Billing' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', required: true },
];

const DEFAULT_REPORTS_COLUMN_KEYS = REPORTS_COLUMNS.map((c) => c.key);

export default function ReportsQueuePage({
  onOpenVisit,
  onFillReport,
  filter: controlledFilter,
  onFilterChange,
}: ReportsQueuePageProps) {
  const [internalFilter, setInternalFilter] = useState<ReportsFilter>('pending');
  const filter = controlledFilter ?? internalFilter;
  const setFilter = (next: ReportsFilter) => {
    setInternalFilter(next);
    onFilterChange?.(next);
  };

  const [rawRows, setRawRows] = useState<VisitListRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() =>
    loadSavedColumnKeys(REPORTS_COLUMNS_STORAGE_KEY, REPORTS_COLUMNS, DEFAULT_REPORTS_COLUMN_KEYS),
  );
  const [batchPreview, setBatchPreview] = useState<{ details: VisitDetail[]; settings: LabSettings } | null>(null);
  const [batchWhatsApp, setBatchWhatsApp] = useState<{ details: VisitDetail[]; settings: LabSettings } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    const repoFilter = filter === 'sign_pending' ? 'all' : filter;
    labApi
      .listReportsQueue(repoFilter)
      .then((r) => {
        setRawRows(r);
        setSelected({});
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load reports queue'));
  }, [filter]);

  const rows = useMemo(() => {
    if (filter === 'sign_pending') {
      return rawRows.filter((r) => r.tests.some((t) => t.status === 'completed' && !t.approved));
    }
    return rawRows;
  }, [rawRows, filter]);

  const selectedIds = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const fetchSelectedDetails = async () => {
    const [settings, ...details] = await Promise.all([
      labApi.getSettings(),
      ...selectedIds.map((id) => labApi.getPatientDetail(id)),
    ]);
    return { settings, details };
  };

  const handleBatchPrint = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const data = await fetchSelectedDetails();
      setBatchPreview(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to open batch print');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchExportPdfs = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setToast(null);
    setError(null);
    try {
      const { settings, details } = await fetchSelectedDetails();
      const items = details.map((d) => ({
        filename: `${sanitizeFilename(`${d.patientSnapshot.fullName}-${d.patientSnapshot.uid}-${d.invoiceNo}`)}.pdf`,
        html: buildReportPrintHtml(d, settings, {
          letterhead: settings.letterheadDefault,
          showSignature: settings.showSignatureDefault,
          layout: d.printMode,
        }),
      }));
      const res = await labApi.batchExportPdfs(items);
      if (res.saved) {
        setToast(`Exported ${res.count} PDF(s) to ${res.dirPath}`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Batch PDF export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBatchWhatsApp = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const data = await fetchSelectedDetails();
      setBatchWhatsApp(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to open batch WhatsApp');
    } finally {
      setBusy(false);
    }
  };

  const allChecked = rows.length > 0 && selectedIds.length === rows.length;
  const visibleSet = new Set(visibleColumns);
  const isColVisible = (key: string) => visibleSet.has(key);
  const visibleColumnCount = REPORTS_COLUMNS.filter((c) => isColVisible(c.key)).length;

  const handleColumnsChange = (nextKeys: string[]) => {
    setVisibleColumns(nextKeys);
    saveColumnKeys(REPORTS_COLUMNS_STORAGE_KEY, nextKeys);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
          <p className="text-xs text-slate-500">Enter lab values, verify sign-off, and run batch print / PDF / WhatsApp</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <>
              <button
                onClick={handleBatchPrint}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                <Printer className="w-3.5 h-3.5" /> Batch Print ({selectedIds.length})
              </button>
              <button
                onClick={handleBatchExportPdfs}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
              >
                <Download className="w-3.5 h-3.5" /> Batch PDFs
              </button>
              <button
                onClick={handleBatchWhatsApp}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Batch WhatsApp
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setColumnsOpen(true)}
            className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 shadow-sm"
          >
            <Columns3 className="w-3.5 h-3.5" /> Columns
          </button>
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            {(
              [
                ['pending', 'Pending'],
                ['sign_pending', 'Sign Pending'],
                ['completed', 'Completed'],
                ['all', 'All'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  filter === k ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}
      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex justify-between items-center">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="underline">Dismiss</button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4 w-8">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      const next: Record<string, boolean> = {};
                      if (checked) rows.forEach((r) => { next[r.visitId] = true; });
                      setSelected(next);
                    }}
                  />
                </th>
                {isColVisible('uid') && <th className="py-3 px-4">Patient ID</th>}
                {isColVisible('patient') && <th className="py-3 px-4">Patient</th>}
                {isColVisible('invoiceNo') && <th className="py-3 px-4">Invoice</th>}
                {isColVisible('visitDate') && <th className="py-3 px-4">Visit Date</th>}
                {isColVisible('tests') && <th className="py-3 px-4">Tests</th>}
                {isColVisible('approval') && <th className="py-3 px-4">Approval</th>}
                {isColVisible('billing') && <th className="py-3 px-4 text-right">Billing</th>}
                {isColVisible('status') && <th className="py-3 px-4">Status</th>}
                {isColVisible('actions') && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.visitId} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={Boolean(selected[r.visitId])}
                      onChange={(e) => setSelected((s) => ({ ...s, [r.visitId]: e.target.checked }))}
                    />
                  </td>
                  {isColVisible('uid') && (
                    <td className="py-3 px-4 font-semibold text-blue-600 whitespace-nowrap">#{r.uid}</td>
                  )}
                  {isColVisible('patient') && (
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{r.title} {r.fullName}</div>
                      <div className="text-xs text-slate-500">{r.age} {r.ageUnit} • {r.gender}</div>
                    </td>
                  )}
                  {isColVisible('invoiceNo') && (
                    <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">{r.invoiceNo}</td>
                  )}
                  {isColVisible('visitDate') && (
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDateShort(r.visitDate)}</td>
                  )}
                  {isColVisible('tests') && (
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {r.tests.map((t) => (
                          <span
                            key={t.id}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              t.approved
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : t.status === 'completed'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {t.name}{t.approved ? ' ✓' : ''}
                          </span>
                        ))}
                      </div>
                    </td>
                  )}
                  {isColVisible('approval') && (
                    <td className="py-3 px-4 whitespace-nowrap">
                      {r.allApproved ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700">
                          Signed
                        </span>
                      ) : r.tests.some((t) => t.status === 'completed' && !t.approved) ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700">
                          Sign Pending
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                          Pending
                        </span>
                      )}
                    </td>
                  )}
                  {isColVisible('billing') && (
                    <td className="py-3 px-4 text-right font-medium text-xs whitespace-nowrap">
                      <div className="text-slate-800">{formatCurrencyINR(r.total)}</div>
                      {r.balance > 0 ? (
                        <div className="text-rose-600">Due {formatCurrencyINR(r.balance)}</div>
                      ) : (
                        <div className="text-emerald-600">Paid</div>
                      )}
                    </td>
                  )}
                  {isColVisible('status') && (
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                          r.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'partial'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                  )}
                  {isColVisible('actions') && (
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => onFillReport(r.visitId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                      >
                        <Edit3 className="w-3 h-3" /> Fill Report
                      </button>
                      <button
                        onClick={() => onOpenVisit(r.visitId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="w-3 h-3" /> Open
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={1 + visibleColumnCount} className="py-10 text-center text-sm text-slate-400">
                    No reports found in this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {batchPreview && (
        <PrintPreviewModal
          open={true}
          onClose={() => setBatchPreview(null)}
          kind="batch"
          detail={batchPreview.details[0]}
          batchDetails={batchPreview.details}
          settings={batchPreview.settings}
          onSettingsChange={(next) => setBatchPreview((prev) => (prev ? { ...prev, settings: next } : prev))}
        />
      )}

      {batchWhatsApp && (
        <BatchWhatsAppModal
          open={true}
          onClose={() => setBatchWhatsApp(null)}
          visits={batchWhatsApp.details}
          settings={batchWhatsApp.settings}
        />
      )}

      {columnsOpen && (
        <CustomizeColumnsModal
          title="Customize Reports Columns"
          columns={REPORTS_COLUMNS}
          visibleKeys={visibleColumns}
          defaultKeys={DEFAULT_REPORTS_COLUMN_KEYS}
          onChange={handleColumnsChange}
          onClose={() => setColumnsOpen(false)}
        />
      )}
    </div>
  );
}
