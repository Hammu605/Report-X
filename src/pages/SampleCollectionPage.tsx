import { useEffect, useState } from 'react';
import { Barcode, CheckSquare, TestTube2 } from 'lucide-react';
import PrintPreviewModal from '../components/PrintPreviewModal';
import { labApi } from '../lib/api';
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
  uid: string;
  patientName: string;
  ageGender: string;
  invoiceNo: string;
  visitDate: string;
}

export default function SampleCollectionPage() {
  const [filter, setFilter] = useState<'pending' | 'collected' | 'all'>('pending');
  const [rows, setRows] = useState<SampleRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [stickerTarget, setStickerTarget] = useState<{ detail: VisitDetail; settings: LabSettings } | null>(null);

  const load = () => {
    labApi.listSampleQueue(filter).then(setRows);
  };

  useEffect(() => {
    load();
  }, [filter]);

  const selectedIds = Object.entries(selected)
    .filter(([, v]) => v)
    .map(([k]) => k);

  const collectSelected = async () => {
    if (selectedIds.length === 0) return;
    await labApi.markSamplesCollected(selectedIds);
    setSelected({});
    load();
  };

  const openStickerForVisit = async (visitId: string) => {
    const [detail, settings] = await Promise.all([labApi.getPatientDetail(visitId), labApi.getSettings()]);
    setStickerTarget({ detail, settings });
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sample collection</h1>
          <p className="text-xs text-slate-500">Track phlebotomy collection and print sample tube barcode stickers</p>
        </div>

        <div className="flex items-center gap-2">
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
            {(['pending', 'collected', 'all'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                  filter === f ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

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
                  <div className="font-semibold text-slate-900">{r.patientName} <span className="text-blue-600 text-xs">#{r.uid}</span></div>
                  <div className="text-xs text-slate-400">{r.ageGender} • {formatDateShort(r.visitDate)}</div>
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
                </td>
                <td className="py-3 px-4 text-right space-x-2">
                  <button
                    onClick={() => openStickerForVisit(r.visitId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                  >
                    <Barcode className="w-3.5 h-3.5" /> Sticker
                  </button>
                  {!r.sampleCollected && (
                    <button
                      onClick={async () => {
                        await labApi.markSamplesCollected([r.visitTestId]);
                        load();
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

      {stickerTarget && (
        <PrintPreviewModal
          open={true}
          onClose={() => setStickerTarget(null)}
          kind="sticker"
          detail={stickerTarget.detail}
          settings={stickerTarget.settings}
        />
      )}
    </div>
  );
}
