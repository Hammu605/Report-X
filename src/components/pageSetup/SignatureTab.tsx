import { CheckCircle2, ImagePlus, Plus, Trash2, ArrowUp, ArrowDown, Save, RefreshCw, X } from 'lucide-react';
import { labApi } from '../../lib/api';
import type { PageSetupSignatory } from '../../shared/types';

interface SignatureTabProps {
  signatories: PageSetupSignatory[];
  setSignatories: (next: PageSetupSignatory[]) => void;
  onError: (msg: string | null) => void;
  onSave?: () => Promise<void> | void;
  saving?: boolean;
}

export default function SignatureTab({
  signatories,
  setSignatories,
  onError,
  onSave,
  saving = false,
}: SignatureTabProps) {
  const handleUploadSig = async (idx: number) => {
    onError(null);
    const dataUrl = await labApi.pickImageDataUrl();
    if (!dataUrl) return;
    setSignatories(
      signatories.map((item, i) => (i === idx ? { ...item, signatureImageDataUrl: dataUrl } : item)),
    );
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= signatories.length) return;
    const copy = [...signatories];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setSignatories(copy);
  };

  const updateSig = (idx: number, patch: Partial<PageSetupSignatory>) => {
    setSignatories(signatories.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const visibleSignatories = signatories.filter(
    (s) => s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim(),
  );

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Top Action Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Signatories ({signatories.length})</h2>
            <p className="text-xs text-slate-500">
              Add doctor, pathologist, or D.M.L.T. signatures shown at the bottom of printed reports
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setSignatories([...signatories, { signatureImageDataUrl: '', title: '', subTitle: '' }])
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-700"
            >
              <Plus className="w-3.5 h-3.5" /> Add Signature
            </button>
            {onSave && (
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-xs font-semibold text-white shadow-sm"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Signatures
              </button>
            )}
          </div>
        </div>

        {/* Signatory Cards Stack (Reportify Pro Video 08 3-col card layout) */}
        <div className="space-y-3">
          {signatories.map((sig, idx) => (
            <div key={idx} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">Signature {idx + 1}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-35 hover:bg-slate-100"
                    title="Move left / up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === signatories.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    className="p-1.5 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-35 hover:bg-slate-100"
                    title="Move right / down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  {signatories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSignatories(signatories.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                      title="Delete signatory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                {/* Col 1: Signature Image Upload */}
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Signature Image</label>
                  {sig.signatureImageDataUrl ? (
                    <div className="border border-slate-200 rounded-lg bg-white p-2 flex flex-col items-center gap-2">
                      <img
                        src={sig.signatureImageDataUrl}
                        alt={`Signature ${idx + 1}`}
                        className="h-14 max-w-full object-contain"
                      />
                      <div className="flex items-center gap-1.5 w-full">
                        <button
                          type="button"
                          onClick={() => handleUploadSig(idx)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 border border-slate-200 rounded text-[11px] font-medium bg-slate-50 hover:bg-slate-100 text-slate-700"
                        >
                          <ImagePlus className="w-3 h-3" /> Change
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSig(idx, { signatureImageDataUrl: '' })}
                          className="px-2 py-1 border border-rose-200 rounded text-[11px] text-rose-600 hover:bg-rose-50"
                          title="Clear signature image"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleUploadSig(idx)}
                      className="w-full h-24 border-2 border-dashed border-slate-300 rounded-lg bg-white hover:bg-blue-50/40 hover:border-blue-300 flex flex-col items-center justify-center gap-1 text-slate-500 transition-colors"
                    >
                      <ImagePlus className="w-4 h-4 text-blue-600" />
                      <span className="text-xs font-medium text-slate-700">Upload</span>
                      <span className="text-[10px] text-slate-400">PNG / JPG</span>
                    </button>
                  )}
                </div>

                {/* Col 2: Title */}
                <div className="md:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Title</label>
                  <input
                    value={sig.title}
                    onChange={(e) => updateSig(idx, { title: e.target.value })}
                    placeholder="e.g., Dr. Manoj Garg"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                  />
                </div>

                {/* Col 3: Multi-line Subtitle / Designation */}
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1.5">
                    Subtitle / Designation
                  </label>
                  <textarea
                    rows={3}
                    value={sig.subTitle}
                    onChange={(e) => updateSig(idx, { subTitle: e.target.value })}
                    placeholder={'e.g., MBBS, M.S.\n(Regd. No. KMC45011)'}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white resize-y leading-relaxed"
                  />
                  {idx > 0 && (
                    <label className="mt-2 inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(sig.hideOnLetterhead)}
                        onChange={(e) => updateSig(idx, { hideOnLetterhead: e.target.checked })}
                      />
                      Hide on Lab Letterhead (use if D.M.L.T. is already printed on letterhead)
                    </label>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-1 flex justify-end">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Supports multiple signatories side-by-side (e.g., Doctor + D.M.L.T.) and multi-line designations
          </div>
        </div>
      </div>

      {/* Full-width Bottom Live Preview (Video 08 style) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">Live Preview</h3>
          <span className="text-[11px] text-slate-400">Appears at the bottom of diagnostic reports</span>
        </div>

        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-inner">
          <div className="h-1.5 bg-blue-600 w-full" />
          <div className="p-6">
            {visibleSignatories.length > 0 ? (
              <div
                className="grid gap-6 items-end"
                style={{
                  gridTemplateColumns: `repeat(${Math.min(4, visibleSignatories.length)}, minmax(0, 1fr))`,
                }}
              >
                {visibleSignatories.map((s, idx) => (
                  <div key={idx} className="text-center flex flex-col items-center">
                    {s.signatureImageDataUrl && (
                      <img
                        src={s.signatureImageDataUrl}
                        alt={s.title || `Signature ${idx + 1}`}
                        className="h-12 max-w-[140px] object-contain mb-1.5"
                      />
                    )}
                    <div className="text-xs font-bold text-slate-900">{s.title || 'Authorized Signatory'}</div>
                    {s.subTitle && (
                      <div className="text-[11px] text-slate-600 whitespace-pre-line leading-snug mt-0.5">
                        {s.subTitle}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                Upload a signature or enter doctor name / D.M.L.T. credentials above to preview.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
