import { useEffect, useMemo, useState } from 'react';
import {
  ArchiveRestore,
  Building2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Globe,
  Mail,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import RefererEditorModal from '../components/referers/RefererEditorModal';
import { labApi } from '../lib/api';
import { getCloudSyncSnapshot, scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR } from '../lib/format';
import {
  deleteRefererPartnerPortalProfile,
  derivePartnerCode,
  suspendRefererInPortal,
  syncRefererPartnerPortalProfile,
} from '../lib/partnerPortalService';
import { getRefererRecoveryRemainingDays, PARTNER_RECOVERY_DAYS } from '../shared/partnerPricing';
import type { Referer, RefererType } from '../shared/types';

const REFERER_TYPES: ReadonlyArray<'ALL' | RefererType> = [
  'ALL',
  'Doctor',
  'Clinic',
  'Hospital',
  'Collection Center',
  'Diagnostic Lab',
  'Other',
];

export default function ReferersPage() {
  const [referers, setReferers] = useState<Referer[]>([]);
  const [deletedReferers, setDeletedReferers] = useState<Referer[]>([]);
  const [viewMode, setViewMode] = useState<'active' | 'recovery'>('active');
  const [stats, setStats] = useState<Record<string, { visits: number; revenue: number; commission: number }>>({});
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | RefererType>('ALL');
  const [partnerFilter, setPartnerFilter] = useState<'ALL' | 'PARTNER_RATE' | 'LETTERHEAD' | 'PORTAL'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Referer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Referer | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<Referer | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const cloud = getCloudSyncSnapshot();

  const load = async () => {
    const expired = await labApi.purgeExpiredDeletedReferers().catch(() => []);
    if (expired.length > 0) {
      await Promise.all(
        expired.map((e) => deleteRefererPartnerPortalProfile(e, undefined, true).catch(() => undefined)),
      );
    }
    const [refs, delRefs, st] = await Promise.all([
      labApi.listReferers(),
      labApi.listDeletedReferers(),
      labApi.getRefererCommissionReport('all'),
    ]);
    setReferers(refs);
    setDeletedReferers(delRefs);
    const map: Record<string, { visits: number; revenue: number; commission: number }> = {};
    for (const s of st) {
      map[s.refererId] = {
        visits: s.visitCount,
        revenue: s.totalBilled,
        commission: s.commissionEarned,
      };
    }
    setStats(map);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referers.filter((r) => {
      if (typeFilter !== 'ALL' && (r.refererType ?? 'Doctor') !== typeFilter) return false;
      if (partnerFilter === 'PARTNER_RATE' && !r.partnerPriceEnabled) return false;
      if (partnerFilter === 'LETTERHEAD' && !r.letterheadEnabled) return false;
      if (partnerFilter === 'PORTAL' && !r.partnerLoginEnabled && !r.partnerBookingEnabled) return false;
      if (!q) return true;
      return [r.name, r.clinic, r.phone, r.email ?? '', r.address ?? '', r.refererType ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [referers, search, typeFilter, partnerFilter]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await labApi.deleteReferer(deleteTarget.id);
      await suspendRefererInPortal(deleteTarget).catch(() => undefined);
      scheduleBackgroundSync();
      setToast(
        `Moved ${deleteTarget.name} to ${PARTNER_RECOVERY_DAYS}-day Recovery Bin and immediately blocked Portal login.`,
      );
      setDeleteTarget(null);
      await load();
    } finally {
      setDeleting(false);
    }
  };

  const handleRestorePartner = async (r: Referer) => {
    setRestoringId(r.id);
    try {
      const restored = await labApi.restoreReferer(r.id);
      if (restored.partnerLoginEnabled || restored.partnerBookingEnabled || restored.letterheadEnabled) {
        await syncRefererPartnerPortalProfile(restored).catch(() => undefined);
      }
      scheduleBackgroundSync();
      setToast(`Restored ${restored.name} with full history, pricing, letterhead & portal login!`);
      await load();
    } finally {
      setRestoringId(null);
    }
  };

  const handleConfirmPurge = async () => {
    if (!purgeTarget) return;
    setDeleting(true);
    try {
      const purged = await labApi.purgeRefererPermanently(purgeTarget.id);
      await deleteRefererPartnerPortalProfile(purged ?? purgeTarget, undefined, true).catch(() => undefined);
      scheduleBackgroundSync();
      setToast(`Permanently deleted ${purgeTarget.name} from local database & Firebase.`);
      setPurgeTarget(null);
      await load();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Referers &amp; Referral Partners</h1>
          <p className="text-xs text-slate-500">
            Manage doctors, clinics, hospitals, collection centers, partner discounts, letterhead rights &amp; portal access
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'active' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active ({referers.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('recovery')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'recovery'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : deletedReferers.length > 0
                    ? 'text-amber-700 hover:bg-amber-50'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArchiveRestore className="w-3.5 h-3.5" />
              Recovery Bin ({deletedReferers.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm"
          >
            <Plus className="w-4 h-4" /> Add Referer
          </button>
        </div>
      </div>

      {toast && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
          {toast}
        </div>
      )}

      {viewMode === 'recovery' ? (
        <div className="space-y-3">
          <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong>7-Day Partner Recovery Bin:</strong> Deleted partners lose Partner Portal login{' '}
              <strong>immediately</strong>, while all their pricing, commissions, visits &amp; letterhead templates are
              safely preserved for {PARTNER_RECOVERY_DAYS} days before permanent erasure.
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                    <th className="py-3 px-4">NAME &amp; CLINIC</th>
                    <th className="py-3 px-4">CONTACT</th>
                    <th className="py-3 px-4">SAVED HISTORY</th>
                    <th className="py-3 px-4">AUTO-PURGE TIMER</th>
                    <th className="py-3 px-4 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deletedReferers.map((r) => {
                    const st = stats[r.id] ?? { visits: 0, revenue: 0, commission: 0 };
                    const daysLeft = getRefererRecoveryRemainingDays(r.deletedAt);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{r.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.refererType || 'Doctor'} {r.clinic ? `• ${r.clinic}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          <div>{r.email || '-'}</div>
                          <div className="text-slate-400">{r.phone || ''}</div>
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <div className="font-semibold text-slate-800">{st.visits} past visits</div>
                          <div className="text-emerald-700 font-medium">
                            {formatCurrencyINR(st.commission)} ({r.commissionPercent}%)
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-semibold">
                            <Clock className="w-3 h-3" />
                            {daysLeft} day{daysLeft === 1 ? '' : 's'} left • Login Blocked
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            disabled={restoringId === r.id}
                            onClick={() => handleRestorePartner(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {restoringId === r.id ? 'Restoring...' : 'Restore'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPurgeTarget(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete Forever
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {deletedReferers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-sm text-slate-400">
                        Recovery Bin is empty. Deleted partners appear here for {PARTNER_RECOVERY_DAYS} days.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>

      {/* Search & Reportify Pro Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, clinic, email or mobile..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | RefererType)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white text-slate-700"
        >
          {REFERER_TYPES.map((t) => (
            <option key={t} value={t}>
              {t === 'ALL' ? 'All Types' : t}
            </option>
          ))}
        </select>
        <select
          value={partnerFilter}
          onChange={(e) => setPartnerFilter(e.target.value as typeof partnerFilter)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white text-slate-700"
        >
          <option value="ALL">All Partners</option>
          <option value="PARTNER_RATE">Partner Pricing ON</option>
          <option value="LETTERHEAD">Letterhead Enabled</option>
          <option value="PORTAL">Portal / Booking Active</option>
        </select>
        <span className="text-xs text-slate-500 font-medium">{filtered.length} partner(s)</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4">NAME &amp; CLINIC</th>
                <th className="py-3 px-4">TYPE</th>
                <th className="py-3 px-4">CONTACT</th>
                <th className="py-3 px-4">PARTNER RATE</th>
                <th className="py-3 px-4">PORTAL / LH</th>
                <th className="py-3 px-4 text-center">VISIBILITY</th>
                <th className="py-3 px-4 text-right">VISITS / EARNED</th>
                <th className="py-3 px-4 text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => {
                const st = stats[r.id] ?? { visits: 0, revenue: 0, commission: 0 };
                const pCode = cloud.user && (r.partnerLoginEnabled || r.partnerBookingEnabled)
                  ? derivePartnerCode(cloud.user.uid, r.id)
                  : null;
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{r.name}</div>
                      {r.clinic && (
                        <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          {r.clinic}
                        </div>
                      )}
                      {pCode && (
                        <div className="text-[10px] font-mono text-indigo-600 mt-0.5">{pCode}</div>
                      )}
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                        {r.refererType || 'Doctor'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-xs text-slate-600 space-y-0.5">
                      {r.phone && (
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" /> {r.phone}
                        </div>
                      )}
                      {r.email && (
                        <div className="flex items-center gap-1 text-slate-500">
                          <Mail className="w-3 h-3 text-slate-400" /> {r.email}
                        </div>
                      )}
                      {!r.phone && !r.email && <span className="text-slate-400">-</span>}
                    </td>

                    <td className="py-3 px-4 text-xs">
                      {r.partnerPriceEnabled ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          {(r.partnerDiscountPercent ?? 0) > 0
                            ? `${r.partnerDiscountPercent}% off MRP`
                            : 'Fixed Partner Rate'}
                        </span>
                      ) : (
                        <span className="text-slate-400">Standard MRP</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-xs">
                      <div className="flex flex-wrap gap-1">
                        {r.partnerLoginEnabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold text-[10px]">
                            <Globe className="w-2.5 h-2.5" /> Portal
                          </span>
                        )}
                        {r.partnerBookingEnabled && (
                          <span className="inline-flex px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[10px]">
                            Booking
                          </span>
                        )}
                        {r.letterheadEnabled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold text-[10px]">
                            <FileText className="w-2.5 h-2.5" /> Partner LH
                          </span>
                        )}
                        {!r.partnerLoginEnabled && !r.partnerBookingEnabled && !r.letterheadEnabled && (
                          <span className="text-slate-400">Disabled</span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      {r.showNameInReport !== false ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          <Eye className="w-3 h-3" /> Visible
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-semibold">
                          <EyeOff className="w-3 h-3" /> Hidden
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right text-xs">
                      <div className="font-semibold text-slate-800">{st.visits} visits</div>
                      <div className="text-emerald-700 font-semibold">
                        {formatCurrencyINR(st.commission)}{' '}
                        <span className="text-slate-400 font-normal">({r.commissionPercent}%)</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(r);
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-400 hover:text-blue-600"
                        title="Edit referer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                        title="Delete referer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                    No referers match the active filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      <RefererEditorModal
        open={modalOpen}
        initial={editing}
        onClose={() => setModalOpen(false)}
        onSaved={async (_saved, msg) => {
          setModalOpen(false);
          scheduleBackgroundSync();
          setToast(msg);
          await load();
        }}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">Move Partner to 7-Day Recovery Bin?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              <strong>{deleteTarget.name}</strong> will be moved to the Recovery Bin for {PARTNER_RECOVERY_DAYS} days.{' '}
              <span className="font-semibold text-rose-600">
                Their Partner Portal login &amp; online bookings will stop immediately
              </span>
              , while all their pricing, letterhead &amp; commission history stay recoverable for {PARTNER_RECOVERY_DAYS} days before permanent erasure.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {deleting ? 'Moving...' : 'Move to Recovery Bin'}
              </button>
            </div>
          </div>
        </div>
      )}

      {purgeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">Permanently Delete Partner?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently erase <strong>{purgeTarget.name}</strong> from local storage and Firebase. Historical patient visits will keep their snapshot name, but the partner cannot be recovered afterward.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPurgeTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmPurge}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-semibold"
              >
                {deleting ? 'Deleting Forever...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
