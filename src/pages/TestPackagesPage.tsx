import { useEffect, useMemo, useState } from 'react';
import { Box, CheckSquare, Edit3, Eye, Plus, Search, Trash2, X } from 'lucide-react';
import BufferedNumberInput from '../components/BufferedNumberInput';
import { labApi } from '../lib/api';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR } from '../lib/format';
import type { TestGroup, TestPackage } from '../shared/types';

export default function TestPackagesPage() {
  const [packages, setPackages] = useState<TestPackage[]>([]);
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailPkgId, setDetailPkgId] = useState<string | null>(null);
  const [pickerModalOpen, setPickerModalOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [modalSearch, setModalSearch] = useState('');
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
      setGroups(g.filter((x) => x.active));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load packages');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const groupMap = useMemo(() => {
    const m = new Map<string, TestGroup>();
    for (const g of groups) m.set(g.id, g);
    return m;
  }, [groups]);

  const detailPkg = useMemo(
    () => (detailPkgId ? packages.find((p) => p.id === detailPkgId) ?? null : null),
    [packages, detailPkgId],
  );

  const groupedChecklist = useMemo(() => {
    const q = (modalOpen ? modalSearch : pickerSearch).trim().toLowerCase();
    const filtered = groups.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q) || g.category.toLowerCase().includes(q),
    );
    const byCat = new Map<string, TestGroup[]>();
    for (const g of filtered) {
      const cat = g.category || 'GENERAL';
      const arr = byCat.get(cat) ?? [];
      arr.push(g);
      byCat.set(cat, arr);
    }
    return Array.from(byCat.entries());
  }, [groups, modalOpen, modalSearch, pickerSearch]);

  const openModal = (pkg?: TestPackage) => {
    setEditId(pkg?.id);
    setCode(pkg?.code ?? '');
    setName(pkg?.name ?? '');
    setDescription(pkg?.description ?? '');
    setMrp(String(pkg?.mrp ?? 0));
    setPartnerPrice(String(pkg?.partnerPrice ?? 0));
    setGroupIds(pkg?.groupIds ?? []);
    setModalSearch('');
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
      scheduleBackgroundSync();
      setModalOpen(false);
      await load();
    } catch (e) {
      setModalError(e instanceof Error ? e.message : 'Failed to save package');
    }
  };

  const handleUpdatePackageGroups = async (pkg: TestPackage, nextGroupIds: string[]) => {
    await labApi.upsertPackage({
      id: pkg.id,
      code: pkg.code,
      name: pkg.name,
      description: pkg.description,
      mrp: pkg.mrp,
      partnerPrice: pkg.partnerPrice,
      groupIds: nextGroupIds,
      active: pkg.active,
    });
    scheduleBackgroundSync();
    await load();
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Test Packages</h1>
          <p className="text-xs text-slate-500">
            Bundle multiple tests with package pricing — click any package to manage included test groups
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm"
        >
          <Plus className="w-4 h-4" /> Create Package
        </button>
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {packages.map((pkg) => {
          const sumIndividual = pkg.groupIds.reduce((s, id) => s + (groupMap.get(id)?.mrp ?? 0), 0);
          return (
            <div
              key={pkg.id}
              onClick={() => setDetailPkgId(pkg.id)}
              className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl p-5 shadow-sm flex flex-col justify-between cursor-pointer transition-colors"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-700">
                    {pkg.code}
                  </span>
                  <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setDetailPkgId(pkg.id)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600"
                      title="Open Package Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(pkg)}
                      className="p-1.5 text-slate-400 hover:text-blue-600"
                      title="Edit Package"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        try {
                          await labApi.deletePackage(pkg.id);
                          scheduleBackgroundSync();
                          if (detailPkgId === pkg.id) setDetailPkgId(null);
                          await load();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to delete package');
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                      title="Delete Package"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <h3 className="font-bold text-slate-900 mt-2">{pkg.name}</h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{pkg.description || 'Diagnostic panel bundle'}</p>
                <div className="mt-3 text-xs text-slate-600">
                  Includes <strong>{pkg.groupIds.length}</strong> test groups
                  {sumIndividual > pkg.mrp && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                      Save {formatCurrencyINR(sumIndividual - pkg.mrp)}
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between text-sm">
                <span className="font-bold text-slate-900">{formatCurrencyINR(pkg.mrp)}</span>
                <span className="text-xs text-slate-500">Partner: {formatCurrencyINR(pkg.partnerPrice)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Reportify Pro Video 05 Package Detail Drawer / Modal */}
      {detailPkg && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Box className="w-4 h-4 text-purple-600" />
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-purple-100 text-purple-800">
                    {detailPkg.code}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">{detailPkg.name}</h3>
                </div>
                <p className="text-xs text-slate-500 mt-1">{detailPkg.description || 'Diagnostic test package bundle'}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openModal(detailPkg)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPkgId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-semibold">Package Price (MRP)</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">{formatCurrencyINR(detailPkg.mrp)}</div>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] text-blue-700 font-semibold">Partner Price</div>
                  <div className="text-lg font-bold text-blue-900 mt-0.5">{formatCurrencyINR(detailPkg.partnerPrice)}</div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-700 font-semibold">Included Tests Value</div>
                  <div className="text-lg font-bold text-emerald-800 mt-0.5">
                    {formatCurrencyINR(
                      detailPkg.groupIds.reduce((sum, id) => sum + (groupMap.get(id)?.mrp ?? 0), 0),
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">
                  Test Groups ({detailPkg.groupIds.length} groups)
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setPickerSearch('');
                    setPickerModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Test Groups
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {detailPkg.groupIds.map((gid) => {
                  const g = groupMap.get(gid);
                  if (!g) return null;
                  return (
                    <div
                      key={gid}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                            {g.code}
                          </span>
                          <span className="text-[10px] uppercase text-slate-400 font-semibold truncate">
                            {g.category}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-900 truncate mt-1">{g.name}</div>
                        <div className="text-[11px] text-slate-500">MRP {formatCurrencyINR(g.mrp)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdatePackageGroups(
                            detailPkg,
                            detailPkg.groupIds.filter((x) => x !== gid),
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                        title="Remove from package"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                {detailPkg.groupIds.length === 0 && (
                  <div className="sm:col-span-2 py-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                    No test groups in this package yet. Click &quot;+ Add Test Groups&quot; above.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Searchable Multi-Select Test Group Checklist Modal (from Detail View) */}
      {pickerModalOpen && detailPkg && (
        <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg max-h-[82vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-blue-600" />
                <h4 className="font-bold text-slate-900 text-sm">Add Test Groups to {detailPkg.name}</h4>
              </div>
              <button type="button" onClick={() => setPickerModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search test code, name, or department..."
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
            <div className="overflow-y-auto p-3 space-y-3 flex-1">
              {groupedChecklist.map(([cat, list]) => (
                <div key={cat}>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 pb-1">
                    {cat}
                  </div>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {list.map((g) => {
                      const included = detailPkg.groupIds.includes(g.id);
                      return (
                        <label
                          key={g.id}
                          className="flex items-center justify-between px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...detailPkg.groupIds, g.id]
                                  : detailPkg.groupIds.filter((id) => id !== g.id);
                                handleUpdatePackageGroups(detailPkg, next);
                              }}
                            />
                            <span className="font-mono font-bold text-blue-700 shrink-0">{g.code}</span>
                            <span className="truncate font-medium text-slate-800">{g.name}</span>
                          </span>
                          <span className="text-slate-500 shrink-0 ml-2">{formatCurrencyINR(g.mrp)}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Package Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">{editId ? 'Edit Package' : 'New Test Package'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            {modalError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{modalError}</div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Package Code" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Package Name" className="px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <BufferedNumberInput min={0} required value={mrp} ariaLabel="Package MRP" onValueChange={(_n, raw) => setMrp(raw)} placeholder="Package MRP" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
              <BufferedNumberInput min={0} value={partnerPrice} ariaLabel="Partner Price" onValueChange={(_n, raw) => setPartnerPrice(raw)} placeholder="Partner Price" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />
            </div>
            <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Included Test Groups ({groupIds.length})</span>
                <input
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Filter tests..."
                  className="px-2.5 py-1 border border-slate-200 rounded-lg text-xs w-48"
                />
              </div>
              <div className="max-h-56 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-2">
                {groupedChecklist.map(([cat, list]) => (
                  <div key={cat}>
                    <div className="text-[10px] font-bold uppercase text-slate-400 px-1">{cat}</div>
                    {list.map((g) => {
                      const checked = groupIds.includes(g.id);
                      return (
                        <label key={g.id} className="flex items-center justify-between px-2 py-1.5 text-xs cursor-pointer hover:bg-slate-50 rounded">
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setGroupIds((prev) =>
                                  e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                                )
                              }
                            />
                            <strong className="font-mono text-blue-700">{g.code}</strong>
                            <span className="truncate">{g.name}</span>
                          </span>
                          <span className="text-slate-500">{formatCurrencyINR(g.mrp)}</span>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg">Cancel</button>
              <button type="button" onClick={handleSave} className="px-4 py-1.5 text-xs bg-blue-600 text-white rounded-lg font-medium">Save Package</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
