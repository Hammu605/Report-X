import { useEffect, useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import type { TestGroup, TestPackage } from '../shared/types';

export default function TestPackagesPage() {
  const [packages, setPackages] = useState<TestPackage[]>([]);
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mrp, setMrp] = useState('');
  const [partnerPrice, setPartnerPrice] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>([]);

  const load = async () => {
    setError(null);
    try {
      const [p, g] = await Promise.all([labApi.listPackages(), labApi.listTestGroups()]);
      setPackages(p);
      setGroups(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load packages');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openModal = (pkg?: TestPackage) => {
    setEditId(pkg?.id);
    setCode(pkg?.code ?? '');
    setName(pkg?.name ?? '');
    setDescription(pkg?.description ?? '');
    setMrp(String(pkg?.mrp ?? 0));
    setPartnerPrice(String(pkg?.partnerPrice ?? 0));
    setGroupIds(pkg?.groupIds ?? []);
    setModalError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!code.trim() || !name.trim()) {
      setModalError('Package code and name are required.');
      return;
    }
    setModalError(null);
    try {
      await labApi.upsertPackage({
        id: editId,
        code: code.trim(),
        name: name.trim(),
        description: description.trim(),
        mrp: Number(mrp) || 0,
        partnerPrice: Number(partnerPrice) || 0,
        groupIds,
        active: true,
      });
      setModalOpen(false);
      load();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save package');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Test packages</h1>
          <p className="text-xs text-slate-500">Bundle multiple test groups into discounted health packages</p>
        </div>
        <button
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg"
        >
          <Plus className="w-4 h-4" /> New Package
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packages.map((pkg) => (
          <div key={pkg.id} className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700">{pkg.code}</span>
                <div className="flex gap-1.5">
                  <button onClick={() => openModal(pkg)} className="p-1 text-slate-400 hover:text-blue-600">
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={async () => {
                      setError(null);
                      try {
                        await labApi.deletePackage(pkg.id);
                        load();
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Failed to delete package');
                      }
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <h3 className="font-bold text-slate-900 mt-2">{pkg.name}</h3>
              <p className="text-xs text-slate-500 mt-1">{pkg.description}</p>
              <div className="mt-3 text-xs text-slate-600">
                Includes <strong>{pkg.groupIds.length}</strong> test groups
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between text-sm">
              <span className="font-bold text-slate-900">{formatCurrencyINR(pkg.mrp)}</span>
              <span className="text-xs text-slate-500">Partner: {formatCurrencyINR(pkg.partnerPrice)}</span>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">{editId ? 'Edit Package' : 'New Test Package'}</h3>
              <button onClick={() => setModalOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
            </div>
            {modalError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{modalError}</div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Package Code" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Package Name" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input type="number" value={mrp} onChange={(e) => setMrp(e.target.value)} placeholder="Package MRP" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input type="number" value={partnerPrice} onChange={(e) => setPartnerPrice(e.target.value)} placeholder="Partner Price" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />

            <div>
              <div className="text-xs font-semibold text-slate-600 mb-1.5">Included Test Groups ({groupIds.length})</div>
              <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                {groups.map((g) => {
                  const checked = groupIds.includes(g.id);
                  return (
                    <label key={g.id} className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-slate-50">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setGroupIds((prev) =>
                              e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                            )
                          }
                        />
                        <strong>{g.code}</strong> — {g.name}
                      </span>
                      <span className="text-slate-500">{formatCurrencyINR(g.mrp)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">Cancel</button>
              <button onClick={handleSave} className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-medium">Save Package</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
