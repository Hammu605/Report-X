import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Eye, MapPin, Phone, Plus, Search, TestTube2 } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatDateShort } from '../lib/format';
import type { BookingRow } from '../shared/types';

export type BookingFilter = 'scheduled' | 'collected' | 'completed' | 'all';

interface BookingsPageProps {
  onOpenPatient: (visitId: string) => void;
  onNewHomeBooking: () => void;
}

const FILTER_TABS: ReadonlyArray<[BookingFilter, string]> = [
  ['scheduled', 'Scheduled'],
  ['collected', 'Collected'],
  ['completed', 'Completed'],
  ['all', 'All'],
];

const STATUS_BADGE: Record<BookingRow['status'], { label: string; className: string }> = {
  scheduled: { label: 'Scheduled', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  collected: { label: 'Collected', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  completed: { label: 'Completed', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export default function BookingsPage({ onOpenPatient, onNewHomeBooking }: BookingsPageProps) {
  const [filter, setFilter] = useState<BookingFilter>('scheduled');
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await labApi.listBookings(filter);
      setRows(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bookings');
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
    return rows.filter((b) =>
      [b.patientName, b.mobile, b.uid, b.invoiceNo, b.collectionSlot, b.collectionAddress, b.testSummary]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [rows, search]);

  const handleMarkSamplesCollected = async (booking: BookingRow) => {
    setBusyVisitId(booking.visitId);
    setError(null);
    setToast(null);
    try {
      const detail = await labApi.getPatientDetail(booking.visitId);
      const pendingIds = detail.visitTests.filter((vt) => !vt.sampleCollected).map((vt) => vt.id);
      if (pendingIds.length > 0) {
        await labApi.markSamplesCollected(pendingIds);
        setToast(`Marked ${pendingIds.length} sample(s) collected for ${booking.patientName}.`);
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark samples collected');
    } finally {
      setBusyVisitId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bookings</h1>
          <p className="text-xs text-slate-500">
            Manage home sample collection slots, addresses, and phlebotomy progress
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            onClick={onNewHomeBooking}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Home Booking
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient name, mobile, UID, slot, or address..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
        <span className="text-xs text-slate-500 font-medium">
          {filteredRows.length} booking{filteredRows.length === 1 ? '' : 's'}
        </span>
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

      {/* Bookings Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4">UID / Patient</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Time Slot</th>
                <th className="py-3 px-4">Address</th>
                <th className="py-3 px-4">Tests & Samples</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-400">
                    Loading home bookings...
                  </td>
                </tr>
              )}

              {!loading &&
                filteredRows.map((b) => {
                  const collected = Math.max(0, b.totalTests - b.pendingSamples);
                  const badge = STATUS_BADGE[b.status];
                  const isBusy = busyVisitId === b.visitId;
                  return (
                    <tr key={b.visitId} className="hover:bg-slate-50 align-top">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-blue-600">#{b.uid}</span>
                          <span className="text-[11px] text-slate-400">• {b.invoiceNo}</span>
                        </div>
                        <div className="font-semibold text-slate-900 mt-0.5">{b.patientName}</div>
                        <div className="text-xs text-slate-400">{b.ageGender}</div>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {b.mobile || '-'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-700">
                        <div className="inline-flex items-center gap-1 font-medium text-slate-800">
                          <CalendarClock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{b.collectionSlot || 'Not specified'}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{formatDateShort(b.visitDate)}</div>
                      </td>

                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                        <div className="inline-flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{b.collectionAddress || '-'}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs">
                        <div className="text-slate-700 font-medium max-w-xs truncate" title={b.testSummary}>
                          {b.testSummary || '-'}
                        </div>
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <TestTube2 className="w-3 h-3 text-slate-400" />
                          <span>
                            {collected} / {b.totalTests} samples collected
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.className}`}
                        >
                          {b.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {b.pendingSamples > 0 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMarkSamplesCollected(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium transition-colors"
                            >
                              <TestTube2 className="w-3.5 h-3.5" />
                              {isBusy ? 'Updating...' : 'Mark Samples Collected'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenPatient(b.visitId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Open Visit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                    {search.trim()
                      ? 'No home bookings match your search.'
                      : 'No home bookings in this queue.'}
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
