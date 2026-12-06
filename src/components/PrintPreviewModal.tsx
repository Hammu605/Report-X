import { useMemo, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { labApi } from '../lib/api';
import { buildReceiptPrintHtml, buildReportPrintHtml, buildSampleStickerHtml } from '../shared/printTemplates';
import type { LabSettings, PrintLayoutMode, ReceiptFormat, VisitDetail, VisitTestDetail } from '../shared/types';

export type PreviewKind = 'report' | 'receipt' | 'sticker';

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  kind: PreviewKind;
  detail: VisitDetail;
  settings: LabSettings;
  singleTestId?: string;
  stickerTests?: VisitTestDetail[];
}

export default function PrintPreviewModal({
  open,
  onClose,
  kind,
  detail,
  settings,
  singleTestId,
  stickerTests,
}: PrintPreviewModalProps) {
  const [letterhead, setLetterhead] = useState(settings.letterheadDefault);
  const [showSignature, setShowSignature] = useState(settings.showSignatureDefault);
  const [layout, setLayout] = useState<PrintLayoutMode>(detail.printMode ?? 'separate');
  const [includePending, setIncludePending] = useState(false);
  const [receiptFormat, setReceiptFormat] = useState<ReceiptFormat>(settings.receiptFormatDefault);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const html = useMemo(() => {
    if (kind === 'receipt') {
      return buildReceiptPrintHtml(detail, settings, receiptFormat);
    }
    if (kind === 'sticker') {
      return buildSampleStickerHtml(detail, stickerTests ?? detail.visitTests, settings);
    }
    return buildReportPrintHtml(detail, settings, {
      letterhead,
      showSignature,
      layout,
      includePending,
      singleTestId,
    });
  }, [kind, detail, settings, receiptFormat, stickerTests, letterhead, showSignature, layout, includePending, singleTestId]);

  if (!open) return null;

  const suggestedName =
    kind === 'receipt'
      ? `${detail.invoiceNo}-${receiptFormat}.pdf`
      : kind === 'sticker'
        ? `${detail.patientSnapshot.uid}-labels.pdf`
        : `${detail.patientSnapshot.fullName.replace(/\s+/g, '_')}-${detail.patientSnapshot.uid}.pdf`;

  const handlePrint = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await labApi.printHtml(html, { silent: false });
      if (!res.success && res.failureReason && res.failureReason !== 'cancelled') {
        setFeedback(`Print failed: ${res.failureReason}`);
      }
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Print error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await labApi.exportPdf(html, suggestedName);
      if (res.saved) {
        setFeedback(`Saved PDF: ${res.filePath}`);
      }
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'PDF export error');
    } finally {
      setBusy(false);
    }
  };

  const hasPending = detail.visitTests.some((t) => t.status === 'pending');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-6xl h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Top Toolbar */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div>
            <div className="font-semibold text-slate-900 text-sm">
              {detail.patientSnapshot.title ? `${detail.patientSnapshot.title} ` : ''}
              {detail.patientSnapshot.fullName}
            </div>
            <div className="text-xs text-slate-500">
              #{detail.patientSnapshot.uid} • {detail.invoiceNo} •{' '}
              {kind === 'report' ? (letterhead ? 'With Letterhead' : 'Without Letterhead') : kind.toUpperCase()}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {kind === 'report' && (
              <>
                <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                  <button
                    onClick={() => setLetterhead(false)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${!letterhead ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                  >
                    Without Letterhead
                  </button>
                  <button
                    onClick={() => setLetterhead(true)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium ${letterhead ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                  >
                    With Letterhead
                  </button>
                </div>

                <button
                  onClick={() => setShowSignature((s) => !s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                    showSignature ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  Signature: {showSignature ? 'ON' : 'OFF'}
                </button>

                {!singleTestId && detail.visitTests.length > 1 && (
                  <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                    <button
                      onClick={() => setLayout('back_to_back')}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${layout === 'back_to_back' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                    >
                      Back-to-back
                    </button>
                    <button
                      onClick={() => setLayout('separate')}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium ${layout === 'separate' ? 'bg-slate-900 text-white' : 'text-slate-600'}`}
                    >
                      Separate
                    </button>
                  </div>
                )}

                {hasPending && !singleTestId && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 px-2">
                    <input
                      type="checkbox"
                      checked={includePending}
                      onChange={(e) => setIncludePending(e.target.checked)}
                    />
                    Include pending
                  </label>
                )}
              </>
            )}

            {kind === 'receipt' && (
              <div className="inline-flex border border-slate-200 rounded-lg p-0.5 bg-slate-50">
                {(['a4', 'a5', '80mm', '58mm'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setReceiptFormat(fmt)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium uppercase ${
                      receiptFormat === fmt ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={handlePrint}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shadow-sm"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>

            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {feedback && (
          <div className="px-5 py-2 bg-blue-50 text-blue-700 text-xs border-b border-blue-100">{feedback}</div>
        )}

        {/* Preview Body */}
        <div className="flex-1 bg-slate-700 p-6 overflow-auto flex justify-center">
          <iframe
            title="Print Preview"
            srcDoc={html}
            className="bg-white shadow-2xl rounded w-full max-w-[840px] min-h-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
