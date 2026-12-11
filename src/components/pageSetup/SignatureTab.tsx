import { Plus, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import type { PageSetupSignatory } from '../../shared/types';

interface SignatureTabProps {
  signatories: PageSetupSignatory[];
  setSignatories: (next: PageSetupSignatory[]) => void;
  onError: (msg: string | null) => void;
}

export default function SignatureTab({ signatories, setSignatories, onError }: SignatureTabProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Signatories (up to 3)</h2>
            <p className="text-[11px] text-slate-500">
              Add pathologist, microbiologist, or technician signatures rendered left-to-right at report bottom.
            </p>
          </div>
          {signatories.length < 3 && (
            <button
              type="button"
              onClick={() => setSignatories([...signatories, { signatureImageDataUrl: '', title: '', subTitle: '' }])}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add Signatory
            </button>
          )}
        </div>

        {signatories.map((sig, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Signatory #{idx + 1}</span>
              {signatories.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSignatories(signatories.filter((_, i) => i !== idx))}
                  className="text-rose-600 hover:underline text-xs inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Doctor / Staff Title</label>
                <input
                  value={sig.title}
                  onChange={(e) =>
                    setSignatories(signatories.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)))
                  }
                  placeholder="Dr. A. Sharma"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qualification / Sub-title</label>
                <input
                  value={sig.subTitle}
                  onChange={(e) =>
                    setSignatories(
                      signatories.map((item, i) => (i === idx ? { ...item, subTitle: e.target.value } : item)),
                    )
                  }
                  placeholder="MD Pathology"
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 text-xs">
              <div className="flex items-center gap-3">
                {sig.signatureImageDataUrl ? (
                  <img
                    src={sig.signatureImageDataUrl}
                    alt="Signature"
                    className="h-9 object-contain border border-slate-100 rounded bg-slate-50 px-2"
                  />
                ) : (
                  <span className="text-slate-400">No signature image</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const url = await labApi.pickImageDataUrl();
                      if (url) {
                        setSignatories(
                          signatories.map((item, i) =>
                            i === idx ? { ...item, signatureImageDataUrl: url } : item,
                          ),
                        );
                      }
                    } catch (e) {
                      onError(e instanceof Error ? e.message : 'Failed to pick signature image');
                    }
                  }}
                  className="text-blue-600 font-medium"
                >
                  {sig.signatureImageDataUrl ? 'Change image' : 'Upload image'}
                </button>
                {sig.signatureImageDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setSignatories(
                        signatories.map((item, i) => (i === idx ? { ...item, signatureImageDataUrl: '' } : item)),
                      )
                    }
                    className="text-rose-600"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="text-xs font-bold text-slate-800">Signature Strip Preview</div>
        <div className="border border-slate-200 rounded-lg p-6 bg-slate-50 flex justify-between items-end gap-4">
          {signatories.map((sig, idx) => (
            <div key={idx} className="text-center flex-1">
              <div className="h-12 flex items-end justify-center mb-1">
                {sig.signatureImageDataUrl ? (
                  <img src={sig.signatureImageDataUrl} alt="" className="max-h-11 object-contain" />
                ) : (
                  <span className="text-[10px] text-slate-400 italic">Signature</span>
                )}
              </div>
              <div className="border-t border-slate-400 pt-1 text-xs font-bold text-slate-900">
                {sig.title || 'Authorized Signatory'}
              </div>
              {sig.subTitle && <div className="text-[10px] text-slate-500">{sig.subTitle}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
