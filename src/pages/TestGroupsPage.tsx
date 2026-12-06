import { useEffect, useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import TestGroupEditorModal from '../components/TestGroupEditorModal';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import type { TestGroup } from '../shared/types';

export default function TestGroupsPage() {
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<TestGroup | null | 'new'>(null);

  const load = () => {
    labApi.listTestGroups().then(setGroups);
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.code.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q),
    );
  }, [groups, query]);

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Test groups</h1>
          <p className="text-xs text-slate-500">Manage pre-loaded and custom pathology test templates ({groups.length})</p>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm"
        >
          <Plus className="w-4 h-4" /> New Test Group
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by code, name, or category..."
            className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm"
          />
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
            {filtered.map((g) => (
              <tr key={g.id} className="hover:bg-slate-50">
                <td className="py-3 px-4 font-mono text-xs font-bold text-blue-600">{g.code}</td>
                <td className="py-3 px-4 font-medium text-slate-900">{g.name}</td>
                <td className="py-3 px-4 text-xs text-slate-500">{g.category}</td>
                <td className="py-3 px-4 text-xs text-slate-600">{g.sampleType}</td>
                <td className="py-3 px-4 text-right text-xs text-slate-600">{g.parameters.length}</td>
                <td className="py-3 px-4 text-right font-semibold text-slate-900">{formatCurrencyINR(g.mrp)}</td>
                <td className="py-3 px-4 text-right text-xs text-slate-600">{formatCurrencyINR(g.partnerPrice)}</td>
                <td className="py-3 px-4 text-right space-x-2">
                  <button
                    onClick={() => setEditing(g)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 rounded text-xs hover:bg-slate-50"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={async () => {
                      await labApi.deleteTestGroup(g.id);
                      load();
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <TestGroupEditorModal
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            await labApi.upsertTestGroup(payload);
            load();
          }}
        />
      )}
    </div>
  );
}
