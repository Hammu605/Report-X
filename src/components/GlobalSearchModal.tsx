import { useEffect, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import { labApi } from '../lib/api';
import { formatDateShort } from '../lib/format';
import type { GlobalSearchResult } from '../shared/types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectVisit: (visitId: string) => void;
}

export default function GlobalSearchModal({ open, onClose, onSelectVisit }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    labApi
      .searchPatients(query)
      .then((rows) => {
        if (!cancelled) setResults(rows);
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-start justify-center pt-20 px-4">
      <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && results.length > 0) {
                onSelectVisit(results[0].visitId);
                onClose();
              }
            }}
            placeholder="Type patient name, UID, invoice number, mobile, or test..."
            className="flex-1 text-sm outline-none text-slate-900 placeholder:text-slate-400"
          />
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
          {loading ? (
            <div className="p-6 text-center text-sm text-slate-400">Searching records...</div>
          ) : results.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">No matching patients or invoices found.</div>
          ) : (
            results.map((r) => (
              <button
                key={r.visitId}
                onClick={() => {
                  onSelectVisit(r.visitId);
                  onClose();
                }}
                className="w-full text-left px-4 py-3 hover:bg-blue-50/60 flex items-center justify-between gap-4 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{r.fullName}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">#{r.uid}</span>
                    <span className="text-xs text-slate-500">{r.invoiceNo}</span>
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {r.mobile ? `${r.mobile} • ` : ''}
                    {r.testSummary || 'No tests'}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{formatDateShort(r.visitDate)}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
