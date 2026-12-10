import { useEffect, useState } from 'react';
import { ChevronRight, FileText, RefreshCw } from 'lucide-react';
import { labApi } from '../lib/api';
import { buildTrendAxisSlots } from '../lib/clinicalHelpers';
import { formatCurrencyINR, formatDateShort, getGreetingForHour } from '../lib/format';
import type { AppRoute } from '../lib/format';
import type { DashboardStats } from '../shared/types';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
  onOpenVisit: (visitId: string) => void;
  onOpenReports?: (filter: 'pending' | 'completed' | 'sign_pending' | 'all') => void;
}

export default function DashboardPage({ onNavigate, onOpenVisit, onOpenReports }: DashboardPageProps) {
  const [range, setRange] = useState<'today' | '7d' | '30d'>('today');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  const load = () => {
    labApi.getDashboardStats(range).then((s) => {
      setStats(s);
      setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }));
    });
  };

  useEffect(() => {
    load();
  }, [range]);

  const now = new Date();
  const dateHeader = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const trendSlots = buildTrendAxisSlots(stats?.trends ?? []);
  const maxPop = Math.max(1, ...(stats?.popularTestGroups.map((p) => p.count) ?? [1]));
  const maxRef = Math.max(1, ...(stats?.referralSources.map((r) => r.count) ?? [1]));

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500">{dateHeader}</div>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">{getGreetingForHour(now.getHours())}</h1>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            {(
              [
                ['today', 'Today'],
                ['7d', '7 days'],
                ['30d', '30 days'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setRange(key)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  range === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={load}
            className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 shadow-sm"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lastUpdated || 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            {range === 'today' ? "Today's patients" : 'Registered patients'}
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats?.patientsCount ?? 0}</span>
            {range === 'today' && (
              <span className={`text-xs font-semibold ${(stats?.patientsDelta ?? 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {(stats?.patientsDelta ?? 0) >= 0 ? `+${stats?.patientsDelta ?? 0}` : stats?.patientsDelta}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-400 mt-1">{range === 'today' ? 'vs. yesterday' : `in ${range}`}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Reports completed</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-slate-900">{stats?.reportsCompleted ?? 0}</span>
            <span className="text-sm text-slate-400">of {stats?.reportsDueToday ?? 0}</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">due {range === 'today' ? 'today' : `in ${range}`}</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Pending reports</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{stats?.pendingReports ?? 0}</div>
          <div className="text-xs text-amber-600 mt-1">
            {stats?.oldestPendingDate ? `oldest: ${formatDateShort(stats.oldestPendingDate)}` : 'All caught up'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">
            {range === 'today' ? 'Revenue today' : 'Revenue'}
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{formatCurrencyINR(stats?.revenueTotal ?? 0)}</div>
          <div className="text-xs text-rose-600 mt-1">{formatCurrencyINR(stats?.revenueDue ?? 0)} due</div>
        </div>
      </div>

      {/* Patient Trends + Work Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Patient trends</h2>
              <p className="text-xs text-slate-500">Registrations vs completed reports, {range}</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-700 inline-block" /> Patients
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" /> Reports
              </span>
            </div>
          </div>

          {trendSlots.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-200 rounded-lg">
              No registrations recorded for this period yet.
            </div>
          ) : (
            <div className="h-52 flex items-end gap-2 pt-4 px-2 border-b border-slate-100">
              {trendSlots.slice(-14).map((t) => (
                <div key={t.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-[24px]">
                  <div className="w-full h-36 flex items-end justify-center gap-1">
                    <div
                      title={`${t.label} • Patients: ${t.registrations}`}
                      style={{ height: `${t.regHeightPct}%` }}
                      className="w-2.5 bg-blue-700 rounded-t transition-all"
                    />
                    <div
                      title={`${t.label} • Completed: ${t.completed}`}
                      style={{ height: `${t.compHeightPct}%` }}
                      className="w-2.5 bg-teal-600 rounded-t transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-slate-400 truncate max-w-full">{t.label.slice(-5)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Work queue</h2>
          <p className="text-xs text-slate-500 mb-4">Items waiting for action</p>

          <div className="divide-y divide-slate-100">
            <button
              onClick={() => (onOpenReports ? onOpenReports('pending') : onNavigate('reports'))}
              className="w-full py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 px-2 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2.5 text-slate-700">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                Pending reports
              </span>
              <span className="flex items-center gap-1 font-semibold text-slate-900">
                {stats?.workQueue.pendingReports ?? 0}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>

            <button
              onClick={() => onNavigate('sample-collection')}
              className="w-full py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 px-2 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2.5 text-slate-700">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Samples not collected
              </span>
              <span className="flex items-center gap-1 font-semibold text-slate-900">
                {stats?.workQueue.samplesNotCollected ?? 0}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>

            <button
              onClick={() => (onOpenReports ? onOpenReports('sign_pending') : onNavigate('reports'))}
              className="w-full py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 px-2 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2.5 text-slate-700">
                <span className="w-2 h-2 rounded-full bg-indigo-500" />
                Signature pending
              </span>
              <span className="flex items-center gap-1 font-semibold text-slate-900">
                {stats?.workQueue.signaturePending ?? 0}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>

            <button
              onClick={() => onNavigate('patients')}
              className="w-full py-3.5 flex items-center justify-between text-sm hover:bg-slate-50 px-2 rounded-lg transition-colors"
            >
              <span className="flex items-center gap-2.5 text-slate-700">
                <span className="w-2 h-2 rounded-full bg-teal-500" />
                Invoices unpaid
              </span>
              <span className="flex items-center gap-1 font-semibold text-slate-900">
                {stats?.workQueue.invoicesUnpaid ?? 0}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 3 Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Popular test groups</h3>
          <p className="text-xs text-slate-500 mb-4">Most frequently ordered</p>
          <div className="space-y-3">
            {(!stats || stats.popularTestGroups.length === 0) && (
              <div className="text-xs text-slate-400">No tests ordered yet.</div>
            )}
            {stats?.popularTestGroups.map((g) => (
              <div key={g.code}>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span className="truncate pr-2">{g.name}</span>
                  <span className="font-bold text-slate-900">{g.count}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 rounded-full" style={{ width: `${(g.count / maxPop) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Referral sources</h3>
          <p className="text-xs text-slate-500 mb-4">Distribution of patient referrals</p>
          <div className="space-y-3">
            {(!stats || stats.referralSources.length === 0) && (
              <div className="text-xs text-slate-400">No referrals recorded yet.</div>
            )}
            {stats?.referralSources.map((r) => (
              <div key={r.name}>
                <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                  <span className="truncate pr-2">{r.name}</span>
                  <span className="font-bold text-slate-900">{r.count}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-teal-600 rounded-full" style={{ width: `${(r.count / maxRef) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">Recent activity</h3>
          <p className="text-xs text-slate-500 mb-4">Latest updates from your lab</p>
          <div className="space-y-2.5">
            {(!stats || stats.recentActivity.length === 0) && (
              <div className="text-xs text-slate-400">No recent lab activity yet.</div>
            )}
            {stats?.recentActivity.map((act) => (
              <button
                key={act.id}
                onClick={() => onOpenVisit(act.visitId)}
                className="w-full text-left flex items-start gap-2.5 p-1.5 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                  <FileText className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-slate-700 leading-snug">{act.text}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{formatDateShort(act.at)}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
