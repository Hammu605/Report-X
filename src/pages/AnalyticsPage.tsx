import { useEffect, useState } from 'react';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import type { AnalyticsSummary } from '../shared/types';

export default function AnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [data, setData] = useState<AnalyticsSummary | null>(null);

  useEffect(() => {
    labApi.getAnalytics(range).then(setData);
  }, [range]);

  const maxDaily = Math.max(1, ...(data?.dailyRevenue.map((d) => d.revenue) ?? [1]));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics</h1>
          <p className="text-sm text-slate-500">Revenue, collections, payment modes, and test performance</p>
        </div>

        <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
          {(
            [
              ['7d', 'Last 7 days'],
              ['30d', 'Last 30 days'],
              ['all', 'All time'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setRange(k)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                range === k ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Total Billed</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{formatCurrencyINR(data?.totalRevenue ?? 0)}</div>
          <div className="text-xs text-slate-400 mt-1">{data?.totalVisits ?? 0} visits</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Collected</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{formatCurrencyINR(data?.totalCollected ?? 0)}</div>
          <div className="text-xs text-slate-400 mt-1">Net after refunds</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Pending Balance</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">{formatCurrencyINR(data?.totalPending ?? 0)}</div>
          <div className="text-xs text-slate-400 mt-1">Due across visits</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Tests Completed</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {data?.completedTests ?? 0} <span className="text-sm font-normal text-slate-400">/ {data?.totalTests ?? 0}</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">Report completion rate</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Daily Revenue</h2>
          {!data || data.dailyRevenue.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-400">No billing records in range.</div>
          ) : (
            <div className="h-52 flex items-end gap-2 pt-4 border-b border-slate-100">
              {data.dailyRevenue.slice(-20).map((d) => (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-[20px]">
                  <div className="w-full h-36 flex items-end justify-center">
                    <div
                      title={`${d.date}: ${formatCurrencyINR(d.revenue)} (${d.visits} visits)`}
                      style={{ height: `${Math.max(4, (d.revenue / maxDaily) * 100)}%` }}
                      className="w-4 bg-blue-600 rounded-t"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400">{d.date.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Collection by Payment Mode</h2>
          <div className="space-y-3">
            {(!data || data.paymentByMode.length === 0) && (
              <div className="text-sm text-slate-400">No payments recorded.</div>
            )}
            {data?.paymentByMode.map((pm) => (
              <div key={pm.mode} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100">
                <span className="text-sm font-medium text-slate-700">{pm.mode}</span>
                <span className="text-sm font-bold text-slate-900">{formatCurrencyINR(pm.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900 mb-3">Top Ordered Tests</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="pb-2">Test Name</th>
                <th className="pb-2 text-right">Orders</th>
                <th className="pb-2 text-right">Billed MRP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data?.topTests.map((t) => (
                <tr key={t.name}>
                  <td className="py-2.5 font-medium text-slate-800">{t.name}</td>
                  <td className="py-2.5 text-right text-slate-600">{t.count}</td>
                  <td className="py-2.5 text-right font-semibold text-slate-900">{formatCurrencyINR(t.revenue)}</td>
                </tr>
              ))}
              {(!data || data.topTests.length === 0) && (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-slate-400">No test orders yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
