import { useEffect, useState } from 'react';
import { Barcode, CheckSquare, FileText, Home, TestTube2 } from 'lucide-react';
import PrintPreviewModal, { type PreviewKind } from '../components/PrintPreviewModal';
import RecentComboboxInput from '../components/RecentComboboxInput';
import { labApi } from '../lib/api';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatDateShort } from '../lib/format';
import type { LabSettings, VisitDetail } from '../shared/types';

interface SampleRow {
  visitTestId: string;
  visitId: string;
  groupCode: string;
  groupName: string;
  sampleType: string;
  sampleCollected: boolean;
  sampleCollectedAt: string | null;
  collectedBy: string;
  isHomeCollection: boolean;
  collectionSlot: string;
  collectionAddress: string;
  uid: string;
  patientName: string;
  ageGender: string;
  invoiceNo: string;
  visitDate: string;
}

export default function SampleCollectionPage() {
  const [filter, setFilter] = useState<'pending' | 'collected' | 'home' | 'all'>('pending');
  const [rows, setRows] = useState<SampleRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [collectedBy, setCollectedBy] = useState('');
  const [recentCollectors, setRecentCollectors] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    detail: VisitDetail;
    settings: LabSettings;
    kind: PreviewKind;
  } | null>(null);

  const load = () => {
    setError(null);
    Promise.all([labApi.listSampleQueue(filter), labApi.listRecentHistory('collected_by')])
      .then(([data, recent]) => {
        setRows(data);
        setRecentCollectors(recent);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load sample queue'));
  };

  useEffect(() => {
    load();
  }, [filter]);

  const selectedIds = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const collectSelected = async () => {
    if (selectedIds.length === 0) return;
    setError(null);
    try {
      await labApi.markSamplesCollected(selectedIds, undefined, collectedBy.trim() || undefined);
      scheduleBackgroundSync();
      setSelected({});
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark samples collected');
    }
  };

  const openPreviewForVisit = async (visitId: string, kind: PreviewKind) => {
    setError(null);
    try {
      const [detail, settings] = await Promise.all([labApi.getPatientDetail(visitId), labApi.getSettings()]);
      setPreviewTarget({ detail, settings, kind });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load sample preview');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sample collection</h1>
          <p className="text-xs text-slate-500">Track phlebotomy & home collection, print collection slips, and barcode tube labels</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <RecentComboboxInput
              value={collectedBy}
              onChange={setCollectedBy}
              recentItems={recentCollectors}
              recentHeading="Recent Collectors (Max 10)"
              placeholder="Phlebotomist name..."
              size="sm"
            />
          </div>
          {selectedIds.length > 0 && (
            <button
              onClick={collectSelected}
              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-3.5 py-2 rounded-lg"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              Mark {selectedIds.length} Collected
            </button>
          )}
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            {(
              [
                ['pending', 'Pending'],
                ['collected', 'Collected'],
                ['home', 'Home Collections'],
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
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
              <th className="py-3 px-4 w-8"></th>
              <th className="py-3 px-4">UID / Patient</th>
              <th className="py-3 px-4">Sample Type</th>
              <th className="py-3 px-4">Test</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.visitTestId} className="hover:bg-slate-50">
                <td className="py-3 px-4">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[r.visitTestId])}
                    onChange={(e) => setSelected((s) => ({ ...s, [r.visitTestId]: e.target.checked }))}
                  />
                </td>
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                    <span>{r.patientName}</span>
                    <span className="text-blue-600 text-xs">#{r.uid}</span>
                    {r.isHomeCollection && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">
                        <Home className="w-3 h-3" /> HOME
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">{r.ageGender} • {formatDateShort(r.visitDate)}</div>
                  {r.isHomeCollection && (r.collectionSlot || r.collectionAddress) && (
                    <div className="text-[11px] text-amber-700 mt-0.5">
                      {r.collectionSlot ? `Slot: ${r.collectionSlot}` : ''}
                      {r.collectionSlot && r.collectionAddress ? ' • ' : ''}
                      {r.collectionAddress}
                    </div>
                  )}
                </td>
                <td className="py-3 px-4 text-xs font-medium text-slate-700">{r.sampleType || 'General'}</td>
                <td className="py-3 px-4 text-xs text-slate-600">{r.groupCode} — {r.groupName}</td>
                <td className="py-3 px-4">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      r.sampleCollected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {r.sampleCollected ? 'Collected' : 'Pending'}
                  </span>
                  {r.collectedBy && (
                    <div className="text-[10px] text-slate-400 mt-0.5">By: {r.collectedBy}</div>
                  )}
                </td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    onClick={() => openPreviewForVisit(r.visitId, 'collection_slip')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                  >
                    <FileText className="w-3.5 h-3.5" /> Slip
                  </button>
                  <button
                    onClick={() => openPreviewForVisit(r.visitId, 'sticker')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                  >
                    <Barcode className="w-3.5 h-3.5" /> Sticker
                  </button>
                  {!r.sampleCollected && (
                    <button
                      onClick={async () => {
                        setError(null);
                        try {
                          await labApi.markSamplesCollected([r.visitTestId], undefined, collectedBy.trim() || undefined);
                          load();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Collection update failed');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
                    >
                      <TestTube2 className="w-3.5 h-3.5" /> Collect
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-sm text-slate-400">
                  No samples in this queue.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {previewTarget && (
        <PrintPreviewModal
          open={true}
          onClose={() => setPreviewTarget(null)}
          kind={previewTarget.kind}
          detail={previewTarget.detail}
          settings={previewTarget.settings}
        />
      )}
    </div>
  );
}
