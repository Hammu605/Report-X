import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  CalendarClock,
  CheckCircle2,
  Eye,
  Inbox,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  TestTube2,
  X,
} from 'lucide-react';
import { labApi } from '../lib/api';
import BufferedNumberInput from '../components/BufferedNumberInput';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR, formatDateShort } from '../lib/format';
import {
  listLabPartnerBookings,
  subscribeLabPartnerBookings,
  updatePartnerBookingStatus,
} from '../lib/partnerPortalService';
import type { BookingRow, PartnerBookingRecord } from '../shared/types';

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
  const [activeTab, setActiveTab] = useState<'inbox' | 'home'>('inbox');
  const [filter, setFilter] = useState<BookingFilter>('scheduled');
  const [rows, setRows] = useState<BookingRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Partner Bookings Inbox state (Reportify Pro Video 01)
  const [partnerBookings, setPartnerBookings] = useState<PartnerBookingRecord[]>([]);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [barcodeQuery, setBarcodeQuery] = useState('');
  const [inboxStatusFilter, setInboxStatusFilter] = useState<'pending' | 'confirmed' | 'all'>('pending');
  const [confirmTarget, setConfirmTarget] = useState<PartnerBookingRecord | null>(null);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [confirmCareOf, setConfirmCareOf] = useState('');
  const [confirmAddress, setConfirmAddress] = useState('');
  const [confirmPaid, setConfirmPaid] = useState(0);
  const [confirming, setConfirming] = useState(false);

  const loadHome = useCallback(async () => {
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

  const loadInbox = useCallback(async () => {
    setInboxLoading(true);
    try {
      const data = await listLabPartnerBookings();
      setPartnerBookings(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load partner bookings');
    } finally {
      setInboxLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  useEffect(() => {
    const unsub = subscribeLabPartnerBookings(
      (data) => {
        setPartnerBookings(data);
        setInboxLoading(false);
      },
      (err) => {
        setError(err.message);
        setInboxLoading(false);
      },
    );
    return () => unsub();
  }, []);

  const pendingInboxCount = useMemo(
    () => partnerBookings.filter((b) => b.status === 'pending' || b.status === 'received').length,
    [partnerBookings],
  );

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

  const filteredInbox = useMemo(() => {
    const q = barcodeQuery.trim().toLowerCase();
    return partnerBookings.filter((b) => {
      if (inboxStatusFilter === 'pending' && (b.status === 'confirmed' || b.status === 'completed')) return false;
      if (inboxStatusFilter === 'confirmed' && b.status !== 'confirmed' && b.status !== 'completed') return false;
      if (!q) return true;
      const barcodeMatch =
        b.sampleBarcodes.some((code) => code.toLowerCase().includes(q)) ||
        b.items.some((it) => (it.sampleBarcode || '').toLowerCase().includes(q));
      const textMatch = [b.bookingCode, b.patientName, b.partnerName, b.mobile]
        .join(' ')
        .toLowerCase()
        .includes(q);
      return barcodeMatch || textMatch;
    });
  }, [partnerBookings, inboxStatusFilter, barcodeQuery]);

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
      await loadHome();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to mark samples collected');
    } finally {
      setBusyVisitId(null);
    }
  };

  const openConfirmBookingModal = (b: PartnerBookingRecord) => {
    const totalExpected = b.items.reduce((s, it) => s + (Number(it.effectivePrice) || 0), 0);
    setConfirmTarget(b);
    setConfirmEmail(b.email || '');
    setConfirmCareOf('');
    setConfirmAddress(b.address || '');
    setConfirmPaid(totalExpected);
  };

  const handleConfirmBooking = async () => {
    if (!confirmTarget) return;
    setConfirming(true);
    setError(null);
    try {
      const detail = await labApi.registerVisit({
        patient: {
          title: confirmTarget.patientTitle || 'Mr.',
          fullName: confirmTarget.patientName,
          age: confirmTarget.age || 0,
          ageUnit: confirmTarget.ageUnit || 'Years',
          gender: confirmTarget.gender || 'Male',
          mobile: confirmTarget.mobile || '',
          email: confirmEmail.trim(),
          address: confirmAddress.trim(),
          careOf: confirmCareOf.trim(),
        },
        refererId: confirmTarget.refererId || null,
        customRefererName: !confirmTarget.refererId ? confirmTarget.partnerName : undefined,
        partnerPriceApplied: Boolean(confirmTarget.partnerPriceApplied),
        isHomeCollection: false,
        collectionSlot: `Partner (${confirmTarget.bookingCode})`,
        collectionAddress: confirmAddress.trim(),
        items: confirmTarget.items.map((it) => ({
          kind: it.kind,
          id: it.id,
          itemDiscount: 0,
          unitPriceOverride: it.effectivePrice,
        })),
        visitDiscount: 0,
        payments: confirmPaid > 0 ? [{ amount: confirmPaid, mode: 'Cash' }] : [],
      });

      const vtIds = detail.visitTests.map((vt) => vt.id);
      if (vtIds.length > 0) {
        await labApi.markSamplesCollected(vtIds, new Date().toISOString(), confirmTarget.partnerName);
      }

      await updatePartnerBookingStatus(confirmTarget.id, {
        status: 'confirmed',
        visitId: detail.id,
        invoiceNo: detail.invoiceNo,
        uid: detail.patientSnapshot.uid,
        reportToken: detail.reportToken,
      });

      scheduleBackgroundSync();
      setToast(
        `Confirmed ${confirmTarget.bookingCode} -> Registered #${detail.patientSnapshot.uid} (${detail.invoiceNo}) & marked ${vtIds.length} sample(s) collected!`,
      );
      setConfirmTarget(null);
      await loadInbox();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to confirm partner booking');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bookings &amp; Partner Inbox</h1>
          <p className="text-xs text-slate-500">
            Receive partner sample tubes via barcode scanner or manage home sample collection slots
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'home' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Home Collections
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'inbox' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              Partner Bookings Inbox
              {pendingInboxCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold">
                  {pendingInboxCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onNewHomeBooking}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            New Home Booking
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex justify-between items-center">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="underline">Dismiss</button>
        </div>
      )}

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex justify-between items-center">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="underline">Dismiss</button>
        </div>
      )}

      {activeTab === 'inbox' ? (
        <div className="space-y-4">
          {/* Tube Barcode Scanner Match Bar (Reportify Pro Video 01) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[260px]">
              <Barcode className="w-4 h-4 text-blue-600 absolute left-3 top-2.5" />
              <input
                value={barcodeQuery}
                onChange={(e) => setBarcodeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredInbox.length === 1 && filteredInbox[0].status !== 'confirmed') {
                    openConfirmBookingModal(filteredInbox[0]);
                  }
                }}
                placeholder="Scan or type a sample barcode (or booking code), then press Enter..."
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  ['pending', 'Pending Receipt'],
                  ['confirmed', 'Confirmed'],
                  ['all', 'All'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInboxStatusFilter(id)}
                  className={`px-3 py-1.5 rounded-md font-medium ${
                    inboxStatusFilter === id ? 'bg-slate-900 text-white' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadInbox}
              disabled={inboxLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${inboxLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="space-y-3">
            {filteredInbox.map((b) => {
              const q = barcodeQuery.trim().toLowerCase();
              const isBarcodeMatched =
                Boolean(q) &&
                (b.sampleBarcodes.some((code) => code.toLowerCase().includes(q)) ||
                  b.items.some((it) => (it.sampleBarcode || '').toLowerCase().includes(q)));
              const totalExpected = b.items.reduce((s, it) => s + (Number(it.effectivePrice) || 0), 0);

              return (
                <div
                  key={b.id}
                  className={`bg-white rounded-xl border p-4 shadow-sm transition-colors ${
                    isBarcodeMatched ? 'border-emerald-400 ring-2 ring-emerald-500/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700">{b.bookingCode}</span>
                        <span className="text-sm font-bold text-slate-900">
                          {b.patientTitle} {b.patientName}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({b.age} {b.ageUnit} / {b.gender})
                        </span>
                        {isBarcodeMatched && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Barcode Match ✓
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            b.status === 'confirmed' || b.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                          }`}
                        >
                          {b.status === 'completed'
                            ? 'Completed'
                            : b.status === 'confirmed'
                              ? 'Confirmed'
                              : 'Pending Sample Receipt'}
                        </span>
                        {b.source === 'lab_direct' && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                            Lab Direct
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-600">
                        Partner: <strong>{b.partnerName}</strong> • Code: <code>{b.partnerCode}</code> • Mobile: {b.mobile || '-'} • Expected Total:{' '}
                        <strong>{formatCurrencyINR(totalExpected)}</strong>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {b.items.map((it, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
                          >
                            <strong>{it.code}</strong> {it.name}
                            {it.sampleBarcode && (
                              <code className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold">
                                #{it.sampleBarcode}
                              </code>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {b.status === 'confirmed' && b.visitId ? (
                        <button
                          type="button"
                          onClick={() => onOpenPatient(b.visitId!)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                        >
                          <Eye className="w-3.5 h-3.5" /> Open Visit (#{b.uid})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openConfirmBookingModal(b)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Confirm Booking &amp; Register
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {!inboxLoading && filteredInbox.length === 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-400">
                No partner portal bookings in this view. Partners submit orders from your Web Partner Portal using their Partner Code.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex bg-slate-50 border border-slate-200 rounded-lg p-1">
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
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by patient name, mobile, UID, slot, or address..."
                className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <span className="text-xs text-slate-500 font-medium">
              {filteredRows.length} booking{filteredRows.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                    <th className="py-3 px-4">UID / Patient</th>
                    <th className="py-3 px-4">Mobile</th>
                    <th className="py-3 px-4">Time Slot</th>
                    <th className="py-3 px-4">Address</th>
                    <th className="py-3 px-4">Tests &amp; Samples</th>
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
                              <span>{collected} / {b.totalTests} samples collected</span>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.className}`}>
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
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-medium"
                                >
                                  <TestTube2 className="w-3.5 h-3.5" />
                                  {isBusy ? 'Updating...' : 'Mark Samples Collected'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenPatient(b.visitId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                              >
                                <Eye className="w-3.5 h-3.5" /> Open Visit
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                  {!loading && filteredRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                        {search.trim() ? 'No home bookings match your search.' : 'No home bookings in this queue.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Confirm Partner Booking Modal (Video 01) */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Confirm Partner Booking ({confirmTarget.bookingCode})
                </h3>
                <p className="text-xs text-slate-500">
                  Registers {confirmTarget.patientName} &amp; marks tubes collected by {confirmTarget.partnerName}
                </p>
              </div>
              <button type="button" onClick={() => setConfirmTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Email (optional)</label>
                <input
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder="patient@email.com"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Care Of (optional)</label>
                <input
                  value={confirmCareOf}
                  onChange={(e) => setConfirmCareOf(e.target.value)}
                  placeholder="Care taker name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">Address (optional)</label>
                <input
                  value={confirmAddress}
                  onChange={(e) => setConfirmAddress(e.target.value)}
                  placeholder="Patient address"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-600 mb-1">Payment Received Now (₹)</label>
                <BufferedNumberInput
                  min={0}
                  value={confirmPaid}
                  ariaLabel="Payment received now"
                  onValueChange={(n) => setConfirmPaid(n === null ? 0 : Math.max(0, n))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-semibold"
                  showRequiredHint={false}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="px-4 py-2 border border-slate-200 rounded-lg text-xs font-medium text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmBooking}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                {confirming ? 'Registering...' : 'Confirm & Create Visit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
