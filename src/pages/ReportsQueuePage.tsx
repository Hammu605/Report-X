import { useEffect, useState } from 'react';
import { Edit3, Eye } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatDateShort } from '../lib/format';
import type { VisitListRow } from '../shared/types';

interface ReportsQueuePageProps {
  onOpenVisit: (visitId: string) => void;
  onFillReport: (visitId: string) => void;
}

export default function ReportsQueuePage({ onOpenVisit, onFillReport }: ReportsQueuePageProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [rows, setRows] = useState<VisitListRow[]>([]);

  useEffect(() => {
    labApi.listReportsQueue(filter).then(setRows);
  }, [filter]);

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
          <p className="text-xs text-slate-500">Enter lab values and verify completed reports</p>
        </div>
        <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
          {(['pending', 'completed', 'all'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize ${
                filter === k ? 'bg-slate-900 text-white' : 'text-slate-600'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
              <th className="py-3 px-4">UID / Date</th>
              <th className="py-3 px-4">Patient</th>
              <th className="py-3 px-4">Tests</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.visitId} className="hover:bg-slate-50">
                <td className="py-3 px-4">
                  <div className="font-semibold text-blue-600">#{r.uid}</div>
                  <div className="text-xs text-slate-400">{formatDateShort(r.visitDate)}</div>
                </td>
                <td className="py-3 px-4">
                  <div className="font-medium text-slate-900">{r.title} {r.fullName}</div>
                  <div className="text-xs text-slate-500">{r.age} {r.ageUnit} • {r.gender}</div>
                </td>
                <td className="py-3 px-4">
                  <div className="flex flex-wrap gap-1">
                    {r.tests.map((t) => (
                      <span
                        key={t.id}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          t.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {t.name}
                      </span>
                    ))}
                  </div>
                </td>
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
                <td className="py-3 px-4 text-right space-x-2">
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
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-sm text-slate-400">
                  No reports found in this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
