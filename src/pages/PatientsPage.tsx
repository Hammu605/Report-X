import { useEffect, useState } from 'react';
import {
  Calendar,
  Columns3,
  Edit3,
  Eye,
  FileText,
  MessageCircle,
  MoreVertical,
  Printer,
  Receipt,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import CustomizeColumnsModal, {
  type ColumnOption,
  loadSavedColumnKeys,
  saveColumnKeys,
} from '../components/CustomizeColumnsModal';
import EditPatientModal from '../components/EditPatientModal';
import PrintPreviewModal, { type PreviewKind } from '../components/PrintPreviewModal';
import { labApi } from '../lib/api';
import { buildWhatsAppReportMessage } from '../lib/clinicalHelpers';
import { formatCurrencyINR, formatDateShort } from '../lib/format';
import { sanitizeFilename } from '../shared/calculations';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type { LabSettings, VisitDetail, VisitListRow } from '../shared/types';

interface PatientsPageProps {
  onOpenVisit: (visitId: string) => void;
  onFillReport?: (visitId: string) => void;
}

const PATIENTS_COLUMNS_STORAGE_KEY = 'reportx.patients.columns';

const PATIENT_COLUMNS: ColumnOption[] = [
  { key: 'uid', label: 'Patient ID', required: true },
  { key: 'patient', label: 'Patient' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'invoiceNo', label: 'Invoice' },
  { key: 'visitDate', label: 'Visit Date' },
  { key: 'tests', label: 'Tests' },
  { key: 'referer', label: 'Referer' },
  { key: 'billing', label: 'Billing' },
  { key: 'status', label: 'Status' },
  { key: 'actions', label: 'Actions', required: true },
];

const DEFAULT_PATIENT_COLUMN_KEYS = PATIENT_COLUMNS.map((c) => c.key);

export default function PatientsPage({ onOpenVisit, onFillReport }: PatientsPageProps) {
  const [rows, setRows] = useState<VisitListRow[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() =>
    loadSavedColumnKeys(PATIENTS_COLUMNS_STORAGE_KEY, PATIENT_COLUMNS, DEFAULT_PATIENT_COLUMN_KEYS),
  );
  const [menuVisitId, setMenuVisitId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VisitListRow | null>(null);

  const [modalDetail, setModalDetail] = useState<{ detail: VisitDetail; settings: LabSettings } | null>(null);
  const [editTarget, setEditTarget] = useState<VisitDetail | null>(null);
  const [previewKind, setPreviewKind] = useState<PreviewKind | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    labApi
      .listPatients({ query, status, fromDate: fromDate || undefined, toDate: toDate || undefined })
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load patients'));
  };

  useEffect(() => {
    load();
  }, [query, status, fromDate, toDate]);

  const loadVisitAndSettings = async (visitId: string) => {
    const [detail, settings] = await Promise.all([labApi.getPatientDetail(visitId), labApi.getSettings()]);
    return { detail, settings };
  };

  const openPreview = async (visitId: string, kind: PreviewKind) => {
    setMenuVisitId(null);
    setError(null);
    try {
      const data = await loadVisitAndSettings(visitId);
      setModalDetail(data);
      setPreviewKind(kind);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load preview');
    }
  };

  const handleRowWhatsApp = async (visitId: string) => {
    setMenuVisitId(null);
    setError(null);
    try {
      const { detail, settings } = await loadVisitAndSettings(visitId);
      const p = detail.patientSnapshot;
      const html = buildReportPrintHtml(detail, settings, {
        letterhead: settings.letterheadDefault,
        showSignature: settings.showSignatureDefault,
        layout: detail.printMode,
      });
      const msg = buildWhatsAppReportMessage(
        { title: p.title, fullName: p.fullName, uid: p.uid, invoiceNo: detail.invoiceNo },
        settings.labName,
        settings.shareTemplatesJson,
        {
          reportToken: detail.reportToken,
          tests: detail.visitTests.map((vt) => vt.groupName).join(', '),
          total: String(detail.total),
          paid: String(detail.paidAmount),
          balance: String(detail.balance),
        },
      );
      const res = await labApi.shareWhatsApp(
        p.mobile,
        msg,
        html,
        `${sanitizeFilename(`${p.fullName}-${p.uid}`)}.pdf`,
      );
      setToast(`PDF saved (${res.pdfPath}) & WhatsApp opened.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to share on WhatsApp');
    }
  };

  const visibleSet = new Set(visibleColumns);
  const isColVisible = (key: string) => visibleSet.has(key);
  const visibleColumnCount = PATIENT_COLUMNS.filter((c) => isColVisible(c.key)).length;

  const handleColumnsChange = (nextKeys: string[]) => {
    setVisibleColumns(nextKeys);
    saveColumnKeys(PATIENTS_COLUMNS_STORAGE_KEY, nextKeys);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5" onClick={() => { if (menuVisitId) setMenuVisitId(null); }}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patients</h1>
          <p className="text-xs text-slate-500">View and manage all registered patients • {rows.length} shown</p>
        </div>

        <button
          type="button"
          onClick={() => setColumnsOpen(true)}
          className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 shadow-sm"
        >
          <Columns3 className="w-3.5 h-3.5" /> Columns
        </button>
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

      {/* Filters bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter Patient ID, Name, Mobile, Invoice"
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-600">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="outline-none" />
            <span>to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="outline-none" />
          </div>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-medium bg-white"
          >
            <option value="all">All Status</option>
            <option value="pending">Pending</option>
            <option value="partial">Partial</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-visible">
        <div className="overflow-x-auto pb-52 min-h-[300px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-200 bg-slate-50/70">
                {isColVisible('uid') && <th className="py-3 px-4">Patient ID</th>}
                {isColVisible('patient') && <th className="py-3 px-4">Patient</th>}
                {isColVisible('mobile') && <th className="py-3 px-4">Mobile</th>}
                {isColVisible('invoiceNo') && <th className="py-3 px-4">Invoice</th>}
                {isColVisible('visitDate') && <th className="py-3 px-4">Visit Date</th>}
                {isColVisible('tests') && <th className="py-3 px-4">Tests</th>}
                {isColVisible('referer') && <th className="py-3 px-4">Referer</th>}
                {isColVisible('billing') && <th className="py-3 px-4 text-right">Billing</th>}
                {isColVisible('status') && <th className="py-3 px-4">Status</th>}
                {isColVisible('actions') && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.visitId} onClick={() => onOpenVisit(r.visitId)} className="hover:bg-slate-50/80 cursor-pointer">
                  {isColVisible('uid') && <td className="py-3 px-4 font-medium text-blue-600 whitespace-nowrap">{r.uid}</td>}
                  {isColVisible('patient') && (
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">
                        {r.title ? `${r.title} ` : ''}
                        {r.fullName}
                        {r.isHomeCollection && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-amber-50 text-amber-700 font-semibold">HOME</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span>{r.age}{r.ageUnit[0]}</span>
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded-full text-[10px] font-bold ${
                            r.gender === 'Female'
                              ? 'bg-teal-50 text-teal-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {r.gender[0]}
                        </span>
                      </div>
                    </td>
                  )}
                  {isColVisible('mobile') && (
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{r.mobile || '-'}</td>
                  )}
                  {isColVisible('invoiceNo') && (
                    <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">{r.invoiceNo}</td>
                  )}
                  {isColVisible('visitDate') && (
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDateShort(r.visitDate)}</td>
                  )}
                  {isColVisible('tests') && (
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {r.tests.map((t) => (
                          <span
                            key={t.id}
                            className={`inline-block max-w-[200px] truncate px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                              t.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {t.code} - {t.name}
                          </span>
                        ))}
                      </div>
                    </td>
                  )}
                  {isColVisible('referer') && <td className="py-3 px-4 text-slate-600">{r.refererName || '-'}</td>}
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
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                          r.allApproved
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'completed'
                              ? 'bg-indigo-50 text-indigo-700'
                              : r.status === 'partial'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {r.allApproved ? 'Signed' : r.status}
                      </span>
                    </td>
                  )}
                  {isColVisible('actions') && (
                  <td className="py-3 px-4 text-right relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => setMenuVisitId((cur) => (cur === r.visitId ? null : r.visitId))}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800"
                      title="Actions"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {menuVisitId === r.visitId && (
                      <div className="absolute right-4 top-10 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-40 text-left text-xs">
                        <button
                          onClick={() => {
                            setMenuVisitId(null);
                            onOpenVisit(r.visitId);
                          }}
                          className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                        >
                          <Eye className="w-3.5 h-3.5" /> Open Detail
                        </button>
                        {onFillReport && (
                          <button
                            onClick={() => {
                              setMenuVisitId(null);
                              onFillReport(r.visitId);
                            }}
                            className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <FileText className="w-3.5 h-3.5" /> Fill Report
                          </button>
                        )}
                        <button
                          onClick={() => openPreview(r.visitId, 'report')}
                          className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                        >
                          <Printer className="w-3.5 h-3.5" /> Print Report
                        </button>
                        <button
                          onClick={() => openPreview(r.visitId, 'receipt')}
                          className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                        >
                          <Receipt className="w-3.5 h-3.5" /> Print Receipt
                        </button>
                        <button
                          onClick={() => handleRowWhatsApp(r.visitId)}
                          className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-emerald-700"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </button>
                        <button
                          onClick={async () => {
                            setMenuVisitId(null);
                            setError(null);
                            try {
                              const { detail } = await loadVisitAndSettings(r.visitId);
                              setEditTarget(detail);
                            } catch (e) {
                              setError(e instanceof Error ? e.message : 'Failed to load patient details');
                            }
                          }}
                          className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit Patient
                        </button>
                        <div className="border-t border-slate-100 my-1" />
                        <button
                          onClick={() => {
                            setMenuVisitId(null);
                            setDeleteTarget(r);
                          }}
                          className="w-full px-3 py-2 hover:bg-rose-50 flex items-center gap-2 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Visit
                        </button>
                      </div>
                    )}
                  </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={visibleColumnCount} className="py-10 text-center text-sm text-slate-400">
                    No patients registered matching filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">Delete Visit?</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Soft-delete visit <strong>{deleteTarget.invoiceNo}</strong> for{' '}
              <strong>{deleteTarget.fullName}</strong>? This excludes its billing & reports from dashboards and queues.
            </p>
            {(deleteTarget.paidAmount > 0 || deleteTarget.tests.some((t) => t.approved)) && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                {deleteTarget.paidAmount > 0 && (
                  <div><strong>Payment Warning:</strong> {formatCurrencyINR(deleteTarget.paidAmount)} collected on this visit will be removed from revenue.</div>
                )}
                {deleteTarget.tests.some((t) => t.approved) && (
                  <div><strong>Signed Reports:</strong> This visit contains approved/signed test reports.</div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setDeleteTarget(null)} className="px-3.5 py-1.5 text-xs border border-slate-200 rounded-lg">
                Cancel
              </button>
              <button
                onClick={async () => {
                  setError(null);
                  try {
                    await labApi.deleteVisit(deleteTarget.visitId);
                    setDeleteTarget(null);
                    setToast('Visit deleted.');
                    load();
                  } catch (e) {
                    setDeleteTarget(null);
                    setError(e instanceof Error ? e.message : 'Delete visit failed');
                  }
                }}
                className="px-4 py-1.5 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold"
              >
                Delete Visit
              </button>
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <EditPatientModal
          open={true}
          onClose={() => setEditTarget(null)}
          detail={editTarget}
          onSaved={() => {
            setToast('Patient details updated.');
            load();
          }}
        />
      )}

      {modalDetail && previewKind && (
        <PrintPreviewModal
          open={true}
          onClose={() => setPreviewKind(null)}
          kind={previewKind}
          detail={modalDetail.detail}
          settings={modalDetail.settings}
          onSettingsChange={(next) => setModalDetail((prev) => (prev ? { ...prev, settings: next } : prev))}
          onVisitUpdated={(updated) => setModalDetail((prev) => (prev ? { ...prev, detail: updated } : prev))}
        />
      )}

      {columnsOpen && (
        <CustomizeColumnsModal
          title="Customize Patients Columns"
          columns={PATIENT_COLUMNS}
          visibleKeys={visibleColumns}
          defaultKeys={DEFAULT_PATIENT_COLUMN_KEYS}
          onChange={handleColumnsChange}
          onClose={() => setColumnsOpen(false)}
        />
      )}
    </div>
  );
}
