import { useEffect, useState } from 'react';
import { Calendar, Search } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import type { VisitListRow } from '../shared/types';

interface PatientsPageProps {
  onOpenVisit: (visitId: string) => void;
}

export default function PatientsPage({ onOpenVisit }: PatientsPageProps) {
  const [rows, setRows] = useState<VisitListRow[]>([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    labApi.listPatients({ query, status, fromDate: fromDate || undefined, toDate: toDate || undefined }).then(setRows);
  }, [query, status, fromDate, toDate]);

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Patients</h1>
        <p className="text-xs text-slate-500">View and manage all registered patients • {rows.length} shown</p>
      </div>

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
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-200 bg-slate-50/70">
                <th className="py-3 px-4">Patient ID</th>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Age / Gender</th>
                <th className="py-3 px-4">Ref By</th>
                <th className="py-3 px-4">Tests</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.visitId} onClick={() => onOpenVisit(r.visitId)} className="hover:bg-slate-50/80 cursor-pointer">
                  <td className="py-3 px-4 font-medium text-blue-600">{r.uid}</td>
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {r.title ? `${r.title} ` : ''}
                    {r.fullName}
                  </td>
                  <td className="py-3 px-4">
                    <span className="text-slate-700 mr-1.5">
                      {r.age}
                      {r.ageUnit[0]}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${
                        r.gender === 'Female'
                          ? 'bg-teal-50 text-teal-700'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {r.gender[0]}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{r.refererName || '-'}</td>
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
                  <td className="py-3 px-4 text-right font-medium text-xs">
                    {r.balance > 0 ? (
                      <span className="text-rose-600">{formatCurrencyINR(r.balance)}</span>
                    ) : (
                      <span className="text-emerald-600">Paid</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenVisit(r.visitId);
                      }}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Open
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    No patients registered matching filters.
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
