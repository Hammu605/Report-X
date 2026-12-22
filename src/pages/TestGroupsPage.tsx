import { useEffect, useMemo, useState } from 'react';
import { Edit3, FolderPlus, Plus, RefreshCw, Search, Sliders, Trash2 } from 'lucide-react';
import BulkEditTestGroupsModal from '../components/BulkEditTestGroupsModal';
import TestGroupEditorModal from '../components/TestGroupEditorModal';
import { labApi } from '../lib/api';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR } from '../lib/format';
import type { TestGroup } from '../shared/types';

type StatusFilter = 'active' | 'archived' | 'all';

export default function TestGroupsPage() {
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; sortOrder: number }>>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<TestGroup | null | 'new'>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (): Promise<boolean> => {
    setError(null);
    try {
      const [g, cats] = await Promise.all([labApi.listTestGroups(), labApi.listTestCategories()]);
      setGroups(g);
      setCategories(cats);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load test catalogue');
      return false;
    }
  };

  const handleSyncDefaultTests = async () => {
    setSyncing(true);
    setError(null);
    setSyncMessage(null);
    try {
      const res = await labApi.syncSeedCatalogue();
      const loaded = await load();
      if (!loaded) return;
      setSyncMessage(
        res.addedGroups > 0 || res.addedPackages > 0
          ? `Added ${res.addedGroups} default test(s) and ${res.addedPackages} package(s). Total tests: ${res.totalGroups}.`
          : `Default catalogue is already up to date (${res.totalGroups} tests).`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to sync default tests');
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const allCategoryNames = useMemo(() => {
    const names = new Set<string>(categories.map((c) => c.name));
    groups.forEach((g) => {
      if (g.category?.trim()) names.add(g.category.trim());
    });
    return Array.from(names).sort();
  }, [categories, groups]);

  const activeCount = useMemo(() => groups.filter((g) => g.active).length, [groups]);
  const archivedCount = useMemo(() => groups.filter((g) => !g.active).length, [groups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups.filter((g) => {
      if (statusFilter === 'active' && !g.active) return false;
      if (statusFilter === 'archived' && g.active) return false;
      if (selectedCategory !== 'All' && g.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        (g.nameOnReport ?? '').toLowerCase().includes(q) ||
        g.code.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
      );
    });
  }, [groups, query, selectedCategory, statusFilter]);

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    setError(null);
    try {
      await labApi.upsertTestCategory(newCategoryName.trim());
      setNewCategoryName('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add category');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Test groups</h1>
          <p className="text-xs text-slate-500">
            Manage pre-loaded & custom pathology templates ({groups.length} tests • {allCategoryNames.length} categories)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSyncDefaultTests}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing...' : 'Sync Default Tests'}
          </button>
          <button
            onClick={() => setCatManagerOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg shadow-sm"
          >
            <FolderPlus className="w-4 h-4" /> Categories
          </button>
          <button
            onClick={() => setBulkEditOpen(true)}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium px-3.5 py-2 rounded-lg shadow-sm"
          >
            <Sliders className="w-4 h-4" /> Bulk Edit
          </button>
          <button
            onClick={() => setEditing('new')}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm"
          >
            <Plus className="w-4 h-4" /> New Test Group
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
          {syncMessage}
        </div>
      )}

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}

      {catManagerOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="text-xs font-bold uppercase text-slate-500">Department / Category Manager</div>
          <div className="flex flex-wrap gap-2">
            {allCategoryNames.map((name) => (
              <span key={name} className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                {name}
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="New department category (e.g. Serology, Hormones)"
              className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
            />
            <button
              onClick={handleAddCategory}
              className="px-3.5 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-medium"
            >
              Add Category
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code, name, print title, or category..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs">
            {(
              [
                { key: 'active', label: `Active (${activeCount})` },
                { key: 'archived', label: `Archived (${archivedCount})` },
                { key: 'all', label: `All (${groups.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  statusFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white"
          >
            <option value="All">All Categories ({groups.length})</option>
            {allCategoryNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Test Name</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Sample</th>
              <th className="py-3 px-4 text-right">Params</th>
              <th className="py-3 px-4 text-right">MRP</th>
              <th className="py-3 px-4 text-right">Partner</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((g) => {
              const isPlainText = g.reportType === 'PLAIN_TEXT';
              const customPrintTitle =
                g.nameOnReport && g.nameOnReport.trim() !== '' && g.nameOnReport.trim() !== g.name.trim()
                  ? g.nameOnReport.trim()
                  : null;
              return (
                <tr key={g.id} className={g.active ? 'hover:bg-slate-50' : 'bg-slate-50/60 opacity-80 hover:bg-slate-100/60'}>
                  <td className="py-3 px-4 font-mono text-xs font-bold text-blue-600">{g.code}</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900">{g.name}</span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          isPlainText
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isPlainText ? 'Plain Text' : 'Params'}
                      </span>
                      {!g.active && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                          Archived
                        </span>
                      )}
                    </div>
                    {customPrintTitle && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Print title: {customPrintTitle}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500">{g.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">{g.sampleType}</td>
                  <td className="py-3 px-4 text-right text-xs text-slate-600">
                    {isPlainText ? '—' : g.parameters.length}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">{formatCurrencyINR(g.mrp)}</td>
                  <td className="py-3 px-4 text-right text-xs text-slate-600">{formatCurrencyINR(g.partnerPrice)}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => setEditing(g)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-xs hover:bg-slate-50 bg-white"
                    >
                      <Edit3 className="w-3 h-3" /> Edit
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await labApi.deleteTestGroup(g.id);
                          load();
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Delete failed');
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-xs text-slate-400">
                  No test groups match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <TestGroupEditorModal
          initial={editing === 'new' ? null : editing}
          categories={allCategoryNames}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            await labApi.upsertTestGroup(payload);
            scheduleBackgroundSync();
            load();
          }}
        />
      )}

      {bulkEditOpen && (
        <BulkEditTestGroupsModal
          groups={groups}
          categories={allCategoryNames}
          onClose={() => setBulkEditOpen(false)}
          onSaved={() => {
            scheduleBackgroundSync();
            load();
          }}
        />
      )}
    </div>
  );
}
