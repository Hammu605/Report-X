import { useState } from 'react';
import { CheckCircle2, MessageCircle, SkipForward, X } from 'lucide-react';
import { labApi } from '../lib/api';
import { buildWhatsAppReportMessage } from '../lib/clinicalHelpers';
import { sanitizeFilename } from '../shared/calculations';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type { LabSettings, VisitDetail } from '../shared/types';

interface BatchWhatsAppModalProps {
  open: boolean;
  onClose: () => void;
  visits: VisitDetail[];
  settings: LabSettings;
}

export default function BatchWhatsAppModal({ open, onClose, visits, settings }: BatchWhatsAppModalProps) {
  const [idx, setIdx] = useState(0);
  const [statuses, setStatuses] = useState<Record<string, 'sent' | 'skipped'>>({});
  const [busy, setBusy] = useState(false);
  const [lastPdfPath, setLastPdfPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open || visits.length === 0) return null;

  const current = visits[Math.min(idx, visits.length - 1)];
  const p = current.patientSnapshot;
  const doneCount = Object.values(statuses).filter((s) => s === 'sent').length;
  const allProcessed = idx >= visits.length;

  const handleSendCurrent = async () => {
    setBusy(true);
    setError(null);
    try {
      const html = buildReportPrintHtml(current, settings, {
        letterhead: settings.letterheadDefault,
        showSignature: settings.showSignatureDefault,
        layout: current.printMode,
      });
      const msg = buildWhatsAppReportMessage(
        { title: p.title, fullName: p.fullName, uid: p.uid, invoiceNo: current.invoiceNo },
        settings.labName,
        settings.shareTemplatesJson,
        {
          reportToken: current.reportToken,
          tests: current.visitTests.map((vt) => vt.groupName).join(', '),
          total: String(current.total),
          paid: String(current.paidAmount),
          balance: String(current.balance),
        },
      );
      const res = await labApi.shareWhatsApp(
        p.mobile,
        msg,
        html,
        `${sanitizeFilename(`${p.fullName}-${p.uid}`)}.pdf`,
      );
      setLastPdfPath(res.pdfPath);
      setStatuses((prev) => ({ ...prev, [current.id]: 'sent' }));
      if (idx + 1 <= visits.length) setIdx((i) => i + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'WhatsApp export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = () => {
    setStatuses((prev) => ({ ...prev, [current.id]: 'skipped' }));
    setIdx((i) => i + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-bold text-slate-900">Batch WhatsApp Sender</h3>
            <p className="text-xs text-slate-500">
              Exports PDF to Documents/Report-X-PDFs & opens WhatsApp per patient ({doneCount}/{visits.length} sent)
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
        )}
        {lastPdfPath && (
          <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
            Latest PDF ready to drop into WhatsApp: <span className="font-mono">{lastPdfPath}</span>
          </div>
        )}

        {allProcessed ? (
          <div className="py-6 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <div className="font-semibold text-slate-900">Queue complete</div>
            <p className="text-xs text-slate-500">Processed all {visits.length} selected patients.</p>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-2">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Step {idx + 1} of {visits.length}</span>
              <span className="font-mono">{current.invoiceNo}</span>
            </div>
            <div className="font-bold text-slate-900 text-base">
              {p.title ? `${p.title} ` : ''}{p.fullName} <span className="text-blue-600 text-xs">#{p.uid}</span>
            </div>
            <div className="text-xs text-slate-600">Mobile: {p.mobile || 'No mobile number on file'}</div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={handleSendCurrent}
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold py-2.5 rounded-lg"
              >
                <MessageCircle className="w-4 h-4" />
                {busy ? 'Generating PDF...' : 'Generate PDF & Open WhatsApp'}
              </button>
              <button
                onClick={handleSkip}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-2 border border-slate-200 bg-white rounded-lg text-xs text-slate-600 hover:bg-slate-100"
              >
                <SkipForward className="w-3.5 h-3.5" /> Skip
              </button>
            </div>
          </div>
        )}

        <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
          {visits.map((v, i) => (
            <div key={v.id} className={`py-2 flex justify-between ${i === idx ? 'font-semibold text-blue-700' : 'text-slate-600'}`}>
              <span>#{v.patientSnapshot.uid} • {v.patientSnapshot.fullName}</span>
              <span className="uppercase text-[11px]">
                {statuses[v.id] ?? (i === idx ? 'Up next' : 'Queued')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
