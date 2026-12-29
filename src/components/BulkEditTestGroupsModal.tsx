import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import BufferedNumberInput from './BufferedNumberInput';
import { labApi } from '../lib/api';
import type { TestGroup } from '../shared/types';

interface BulkEditTestGroupsModalProps {
  groups: TestGroup[];
  categories: string[];
  onClose: () => void;
  onSaved: () => void;
}

interface EditableBulkRow {
  id: string;
  code: string;
  category: string;
  name: string;
  nameOnReport: string;
  mrp: string;
  partnerPrice: string;
  active: boolean;
}

function isRowModified(row: EditableBulkRow, orig: TestGroup | undefined): boolean {
  if (!orig) return false;
  if (row.name.trim() !== orig.name.trim()) return true;
  if (row.nameOnReport.trim() !== (orig.nameOnReport ?? '').trim()) return true;
  if (row.active !== orig.active) return true;
  const parsedMrp = row.mrp.trim() === '' ? Number.NaN : Number(row.mrp);
  const parsedPartner = row.partnerPrice.trim() === '' ? Number.NaN : Number(row.partnerPrice);
  if (parsedMrp !== orig.mrp) return true;
  if (parsedPartner !== orig.partnerPrice) return true;
  return false;
}

export default function BulkEditTestGroupsModal({
  groups,
  categories,
  onClose,
  onSaved,
}: BulkEditTestGroupsModalProps) {
  const [rows, setRows] = useState<EditableBulkRow[]>(() =>
    groups.map((g) => ({
      id: g.id,
      code: g.code,
      category: g.category,
      name: g.name,
      nameOnReport: g.nameOnReport ?? '',
      mrp: String(g.mrp),
      partnerPrice: String(g.partnerPrice),
      active: g.active,
    })),
  );
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const originalById = useMemo(() => {
    const map = new Map<string, TestGroup>();
    groups.forEach((g) => map.set(g.id, g));
    return map;
  }, [groups]);

  const modifiedRows = useMemo(
    () => rows.filter((r) => isRowModified(r, originalById.get(r.id))),
    [rows, originalById],
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (selectedCategory !== 'All' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.nameOnReport.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [rows, query, selectedCategory]);

  const updateRow = (id: string, patch: Partial<EditableBulkRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleSave = async () => {
    if (modifiedRows.length === 0) return;

    for (const r of modifiedRows) {
      if (!r.name.trim()) {
        setError(`Test Name cannot be empty for ${r.code}.`);
        return;
      }
      const parsedMrp = Number(r.mrp);
      const parsedPartner = Number(r.partnerPrice);
      if (r.mrp.trim() === '' || !Number.isFinite(parsedMrp) || parsedMrp < 0) {
        setError(`Enter a valid non-negative MRP for ${r.code}.`);
        return;
      }
      if (r.partnerPrice.trim() === '' || !Number.isFinite(parsedPartner) || parsedPartner < 0) {
        setError(`Enter a valid non-negative Partner Rate for ${r.code}.`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      await labApi.bulkUpdateTestGroups(
        modifiedRows.map((r) => ({
          id: r.id,
          name: r.name.trim(),
          nameOnReport: r.nameOnReport.trim(),
          mrp: Number(r.mrp),
          partnerPrice: Number(r.partnerPrice),
          active: r.active,
        })),
      );
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk update failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-6xl max-h-[90vh] rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-bold text-slate-900 text-base">Bulk Edit Test Catalogue</h2>
            <span
              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                modifiedRows.length > 0
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              {modifiedRows.length} modified
            </span>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by code, test name, or print title..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-sm bg-white"
            />
          </div>
          <div className="flex items-center gap-3">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium bg-white"
            >
              <option value="All">All Categories ({rows.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">
              Showing {filteredRows.length} of {rows.length}
            </span>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            {error}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200">
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-2.5 px-4 w-28">Code</th>
                <th className="py-2.5 px-3">Test Name</th>
                <th className="py-2.5 px-3">Name on Report</th>
                <th className="py-2.5 px-3 w-28 text-right">MRP (₹)</th>
                <th className="py-2.5 px-3 w-32 text-right">Partner Rate (₹)</th>
                <th className="py-2.5 px-4 w-32 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const modified = isRowModified(row, originalById.get(row.id));
                return (
                  <tr key={row.id} className={modified ? 'bg-amber-50/50' : 'hover:bg-slate-50/70'}>
                    <td className="py-2 px-4 font-mono text-xs font-bold text-blue-600 align-middle">
                      {row.code}
                    </td>
                    <td className="py-2 px-3">
                      <input
                        value={row.name}
                        onChange={(e) => updateRow(row.id, { name: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        value={row.nameOnReport}
                        onChange={(e) => updateRow(row.id, { nameOnReport: e.target.value })}
                        placeholder="(defaults to Test Name)"
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <BufferedNumberInput
                        min={0}
                        required
                        value={row.mrp}
                        ariaLabel={`MRP for ${row.name}`}
                        onValueChange={(_n, raw) => updateRow(row.id, { mrp: raw })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-right font-medium"
                        showRequiredHint={false}
                      />
                    </td>
                    <td className="py-2 px-3">
                      <BufferedNumberInput
                        min={0}
                        value={row.partnerPrice}
                        ariaLabel={`Partner price for ${row.name}`}
                        onValueChange={(_n, raw) => updateRow(row.id, { partnerPrice: raw })}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white text-right font-medium"
                        showRequiredHint={false}
                      />
                    </td>
                    <td className="py-2 px-4 text-center">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                        <input
                          type="checkbox"
                          checked={row.active}
                          onChange={(e) => updateRow(row.id, { active: e.target.checked })}
                          className="rounded border-slate-300"
                        />
                        <span
                          className={`font-medium ${
                            row.active ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {row.active ? 'Active' : 'Archived'}
                        </span>
                      </label>
                    </td>
                  </tr>
                );
              })}
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    No tests match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="text-xs text-slate-500">
            {modifiedRows.length > 0
              ? `${modifiedRows.length} test${modifiedRows.length === 1 ? '' : 's'} will be updated.`
              : 'Edit any row above to enable saving.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving || modifiedRows.length === 0}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : `Save Changes (${modifiedRows.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
