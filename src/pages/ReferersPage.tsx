import { useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import type { Referer, RefererCommissionRow } from '../shared/types';

export default function ReferersPage() {
  const [referers, setReferers] = useState<Referer[]>([]);
  const [commissions, setCommissions] = useState<RefererCommissionRow[]>([]);
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [clinic, setClinic] = useState('');
  const [commissionPercent, setCommissionPercent] = useState('0');
  const [notes, setNotes] = useState('');

  const load = async () => {
    setError(null);
    try {
      const [r, c] = await Promise.all([labApi.listReferers(), labApi.getRefererCommissionReport(range)]);
      setReferers(r);
      setCommissions(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load referers');
    }
  };

  useEffect(() => {
    load();
  }, [range]);

  const openModal = (r?: Referer) => {
    setEditId(r?.id);
    setName(r?.name ?? '');
    setPhone(r?.phone ?? '');
    setClinic(r?.clinic ?? '');
    setCommissionPercent(String(r?.commissionPercent ?? 0));
    setNotes(r?.notes ?? '');
    setModalError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setModalError('Referer name is required.');
      return;
    }
    setModalError(null);
    try {
      await labApi.upsertReferer({
        id: editId,
        name: name.trim(),
        phone: phone.trim(),
        clinic: clinic.trim(),
        commissionPercent: Number(commissionPercent) || 0,
        notes: notes.trim(),
      });
      setModalOpen(false);
      load();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save referer');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Referers</h1>
          <p className="text-xs text-slate-500">Manage referring doctors, clinics, and commission summary</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
            {(['7d', '30d', 'all'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setRange(k)}
                className={`px-3 py-1 rounded-md text-xs font-medium ${
                  range === k ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {k === 'all' ? 'All time' : `Last ${k}`}
              </button>
            ))}
          </div>
          <button
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Add Referer
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
              <th className="py-3 px-4">Doctor / Referer</th>
              <th className="py-3 px-4">Clinic</th>
              <th className="py-3 px-4">Phone</th>
              <th className="py-3 px-4 text-right">Visits</th>
              <th className="py-3 px-4 text-right">Billed</th>
              <th className="py-3 px-4 text-right">Comm %</th>
              <th className="py-3 px-4 text-right">Earned</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {commissions.map((row) => {
              const refObj = referers.find((x) => x.id === row.refererId);
              return (
                <tr key={row.refererId} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{row.name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{row.clinic || '-'}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{row.phone || '-'}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{row.visitCount}</td>
                  <td className="py-3 px-4 text-right text-slate-700">{formatCurrencyINR(row.totalBilled)}</td>
                  <td className="py-3 px-4 text-right text-slate-600">{row.commissionPercent}%</td>
                  <td className="py-3 px-4 text-right font-semibold text-emerald-700">{formatCurrencyINR(row.commissionEarned)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {refObj && (
                      <button
                        onClick={() => openModal(refObj)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-xs hover:bg-slate-50"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        setError(null);
                        try {
                          await labApi.deleteReferer(row.refererId);
                          load();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to delete referer');
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {commissions.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                  No referring doctors added yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">{editId ? 'Edit Referer' : 'Add Referer'}</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {modalError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{modalError}</div>
            )}
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Doctor / Referer Name *" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            <input value={clinic} onChange={(e) => setClinic(e.target.value)} placeholder="Clinic / Hospital" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone Number" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Commission % (waived when Partner Price ON)</label>
              <input type="number" min={0} max={100} value={commissionPercent} onChange={(e) => setCommissionPercent(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">Cancel</button>
              <button onClick={handleSave} className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-medium">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
