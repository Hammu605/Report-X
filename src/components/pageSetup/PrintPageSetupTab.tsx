import { useState } from 'react';
import { FileText, ImagePlus, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import { convertPdfLetterheadToImages } from '../../lib/pdfLetterheadConverter';
import type { LabLetterheadTemplate, LabSettings, PageSetupSignatory } from '../../shared/types';
import NumericMmInput from './NumericMmInput';
import ScaledA4Frame from './ScaledA4Frame';

export type PreviewPaperMode = 'letterhead' | 'invoice';

interface PrintPageSetupTabProps {
  draft: LabSettings;
  letterheads: LabLetterheadTemplate[];
  selectedLetterheadId: string | null;
  setSelectedLetterheadId: (id: string | null) => void;
  onChangeLetterheads: (next: LabLetterheadTemplate[], persistImmediately?: boolean, toastMsg?: string) => Promise<void> | void;
  signatories: PageSetupSignatory[];
  previewPaper: PreviewPaperMode;
  setPreviewPaper: (paper: PreviewPaperMode) => void;
  previewMode: 'box' | 'sheet';
  setPreviewMode: (mode: 'box' | 'sheet') => void;
  liveSheetHtml: string;
  onError: (msg: string | null) => void;
  onSave?: () => Promise<void> | void;
  saving?: boolean;
}

export default function PrintPageSetupTab({
  draft,
  letterheads,
  selectedLetterheadId,
  setSelectedLetterheadId,
  onChangeLetterheads,
  signatories,
  previewPaper,
  setPreviewPaper,
  previewMode,
  setPreviewMode,
  liveSheetHtml,
  onError,
  onSave,
  saving = false,
}: PrintPageSetupTabProps) {
  const [uploadingFile, setUploadingFile] = useState(false);

  const selected =
    letterheads.find((l) => l.id === selectedLetterheadId) ?? letterheads[0] ?? null;
  const pageWidthMm = draft.paperSize === 'A5' ? 148 : draft.paperSize === 'Letter' ? 216 : 210;
  const pageHeightMm = draft.paperSize === 'A5' ? 210 : draft.paperSize === 'Letter' ? 279 : 297;

  const topMm = selected?.topMarginMm ?? 30;
  const bottomMm = selected?.bottomMarginMm ?? 20;
  const leftMm = selected?.leftMarginMm ?? 8;
  const rightMm = selected?.rightMarginMm ?? 8;

  const topPct = Math.min(48, (topMm / pageHeightMm) * 100);
  const bottomPct = Math.min(45, (bottomMm / pageHeightMm) * 100);
  const leftPct = Math.min(28, (leftMm / pageWidthMm) * 100);
  const rightPct = Math.min(28, (rightMm / pageWidthMm) * 100);

  const activeSignCount = signatories.filter(
    (s) => s.signatureImageDataUrl || s.title.trim() || s.subTitle.trim(),
  ).length;

  const handleAddLetterheads = async () => {
    onError(null);
    const picked = await labApi.pickLetterheadFiles();
    if (!picked || picked.length === 0) return;
    setUploadingFile(true);
    try {
      const additions: LabLetterheadTemplate[] = [];
      for (const item of picked) {
        let dataUrl = item.dataUrl;
        const baseName = item.name.replace(/\.(pdf|png|jpe?g|webp|svg)$/i, '').trim() || `Letterhead ${letterheads.length + additions.length + 1}`;
        if (item.mimeType === 'application/pdf' || /\.pdf$/i.test(item.name)) {
          const pages = await convertPdfLetterheadToImages(item, 1);
          if (pages.length === 0 || !pages[0].dataUrl) {
            throw new Error(`Could not convert page 1 of "${item.name}".`);
          }
          dataUrl = pages[0].dataUrl;
        }
        if (!dataUrl) continue;
        additions.push({
          id: `lh-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: baseName,
          imageDataUrl: dataUrl,
          topMarginMm: selected?.topMarginMm ?? 30,
          bottomMarginMm: selected?.bottomMarginMm ?? 20,
          leftMarginMm: selected?.leftMarginMm ?? 8,
          rightMarginMm: selected?.rightMarginMm ?? 8,
        });
      }
      if (additions.length === 0) return;
      const next = [...letterheads, ...additions];
      setSelectedLetterheadId(additions[additions.length - 1].id);
      setPreviewPaper('letterhead');
      await onChangeLetterheads(next, true, `Added ${additions.length} reference letterhead${additions.length > 1 ? 's' : ''}.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Failed to load letterhead file');
    } finally {
      setUploadingFile(false);
    }
  };

  const updateSelected = (patch: Partial<LabLetterheadTemplate>) => {
    if (!selected) return;
    const next = letterheads.map((lh) => (lh.id === selected.id ? { ...lh, ...patch } : lh));
    void onChangeLetterheads(next, false);
  };

  const handleDelete = async (id: string) => {
    const next = letterheads.filter((lh) => lh.id !== id);
    if (selectedLetterheadId === id) {
      setSelectedLetterheadId(next[0]?.id ?? null);
    }
    await onChangeLetterheads(next, true, 'Letterhead removed.');
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Print Page Setup</h2>
            <p className="text-xs text-slate-500">
              Add multiple named reference letterheads (Image / PDF) and set separate Top, Bottom, Left &amp; Right margins for each one.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">
            Setup status: {letterheads.length} Letterhead{letterheads.length === 1 ? '' : 's'} • {activeSignCount} Signatory
          </span>
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Page Setup
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Multiple Letterheads + Individual 4-Margin Controls (Left) | Large Blue-Shaded Preview (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-4">
          {/* 1. Multiple Named Letterheads List */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reference Letterheads ({letterheads.length})</h3>
                <p className="text-[11px] text-slate-500">
                  Hidden on paper print • Shown in QR scan &amp; for margin alignment.
                </p>
              </div>
              <button
                type="button"
                disabled={uploadingFile}
                onClick={handleAddLetterheads}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm shrink-0"
              >
                {uploadingFile ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                {uploadingFile ? 'Adding...' : 'Add Letterhead'}
              </button>
            </div>

            {letterheads.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center space-y-2 bg-slate-50/70">
                <ImagePlus className="w-7 h-7 text-slate-400 mx-auto" />
                <div className="text-xs font-semibold text-slate-700">No reference letterheads added yet</div>
                <p className="text-[11px] text-slate-500">
                  Upload A4 PNG/JPG/WebP/SVG images or single-page PDFs to appear in Print Preview.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                {letterheads.map((lh) => {
                  const isActive = selected?.id === lh.id;
                  return (
                    <div
                      key={lh.id}
                      onClick={() => {
                        setSelectedLetterheadId(lh.id);
                        setPreviewPaper('letterhead');
                      }}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-colors ${
                        isActive
                          ? 'border-blue-500 bg-blue-50/60 ring-1 ring-blue-500/30'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <img
                        src={lh.imageDataUrl}
                        alt={lh.name}
                        className="w-10 h-14 object-cover rounded border border-slate-200 bg-white shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={lh.name}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = letterheads.map((x) =>
                              x.id === lh.id ? { ...x, name: e.target.value } : x,
                            );
                            void onChangeLetterheads(next, false);
                          }}
                          placeholder="Letterhead name..."
                          className="w-full px-2 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                        <div className="text-[10px] text-slate-500">
                          Top {lh.topMarginMm} • Bottom {lh.bottomMarginMm} • Left {lh.leftMarginMm} • Right {lh.rightMarginMm} mm
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(lh.id);
                        }}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                        title={`Delete ${lh.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Per-Letterhead Independent Margins (Top, Bottom, Left, Right) */}
          {selected && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Margins for &ldquo;{selected.name}&rdquo;
                </h3>
                <p className="text-xs text-slate-500">
                  Blue shaded zones on the preview show where your pre-printed header/footer/borders sit.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NumericMmInput
                  label="Top Margin (mm)"
                  suffix={`${(topMm / 10).toFixed(1)} cm`}
                  value={topMm}
                  min={0}
                  max={120}
                  onCommit={(v) => updateSelected({ topMarginMm: v })}
                />
                <NumericMmInput
                  label="Bottom Margin (mm)"
                  suffix={`${(bottomMm / 10).toFixed(1)} cm`}
                  value={bottomMm}
                  min={0}
                  max={120}
                  onCommit={(v) => updateSelected({ bottomMarginMm: v })}
                />
                <NumericMmInput
                  label="Left Margin (mm)"
                  suffix={`${(leftMm / 10).toFixed(1)} cm`}
                  value={leftMm}
                  min={0}
                  max={60}
                  onCommit={(v) => updateSelected({ leftMarginMm: v })}
                />
                <NumericMmInput
                  label="Right Margin (mm)"
                  suffix={`${(rightMm / 10).toFixed(1)} cm`}
                  value={rightMm}
                  min={0}
                  max={60}
                  onCommit={(v) => updateSelected({ rightMarginMm: v })}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Large Live Preview with Blue Margin Shade */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm sticky top-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Preview</h3>
              <p className="text-[11px] text-slate-500">
                {previewPaper === 'letterhead' && selected
                  ? `${selected.name} • Top ${topMm}mm • Bottom ${bottomMm}mm • Left ${leftMm}mm • Right ${rightMm}mm`
                  : previewPaper === 'invoice'
                    ? 'Invoice (Designed A4) • Custom header, signatures & 2-col bottom lines'
                    : 'Add a letterhead on the left to adjust margins'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('box')}
                  className={`px-2.5 py-1 rounded ${previewMode === 'box' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Zones
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('sheet')}
                  className={`px-2.5 py-1 rounded ${previewMode === 'sheet' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Full Report
                </button>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewPaper('letterhead')}
                  className={`px-2.5 py-1 rounded ${previewPaper === 'letterhead' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Letterhead
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPaper('invoice')}
                  className={`px-2.5 py-1 rounded ${previewPaper === 'invoice' ? 'bg-slate-900 text-white font-semibold' : 'text-slate-600'}`}
                >
                  Invoice
                </button>
              </div>
            </div>
          </div>

          {previewMode === 'box' ? (
            <div className="w-full rounded-xl border border-slate-300 bg-slate-200/70 p-4 flex justify-center">
              <div
                className="relative w-full bg-white border border-slate-300 shadow-lg rounded-sm overflow-hidden"
                style={{ aspectRatio: `${pageWidthMm} / ${pageHeightMm}`, maxWidth: '500px' }}
              >
                {previewPaper === 'letterhead' && selected?.imageDataUrl && (
                  <img
                    src={selected.imageDataUrl}
                    alt={selected.name}
                    className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                  />
                )}

                {/* Translucent BLUE Shaded Margin Overlays */}
                {previewPaper === 'letterhead' && topPct > 0 && (
                  <div
                    className="absolute top-0 left-0 right-0 flex items-center justify-center bg-blue-500/25 border-b-2 border-dashed border-blue-600 pointer-events-none"
                    style={{ height: `${topPct}%` }}
                  >
                    <span className="px-2 py-0.5 rounded bg-blue-600 text-[10px] font-bold text-white shadow-sm">
                      Top {topMm}mm ({(topMm / 10).toFixed(1)}cm)
                    </span>
                  </div>
                )}

                {previewPaper === 'letterhead' && bottomPct > 0 && (
                  <div
                    className="absolute bottom-0 left-0 right-0 flex items-center justify-center bg-blue-500/25 border-t-2 border-dashed border-blue-600 pointer-events-none"
                    style={{ height: `${bottomPct}%` }}
                  >
                    <span className="px-2 py-0.5 rounded bg-blue-600 text-[10px] font-bold text-white shadow-sm">
                      Bottom {bottomMm}mm ({(bottomMm / 10).toFixed(1)}cm)
                    </span>
                  </div>
                )}

                {previewPaper === 'letterhead' && leftPct > 0 && (
                  <div
                    className="absolute left-0 flex items-center justify-center bg-blue-500/20 border-r-2 border-dashed border-blue-600 pointer-events-none"
                    style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, width: `${leftPct}%` }}
                  >
                    <span className="px-1 py-0.5 rounded bg-blue-600 text-[9px] font-bold text-white -rotate-90 whitespace-nowrap shadow-sm">
                      L {leftMm}mm
                    </span>
                  </div>
                )}

                {previewPaper === 'letterhead' && rightPct > 0 && (
                  <div
                    className="absolute right-0 flex items-center justify-center bg-blue-500/20 border-l-2 border-dashed border-blue-600 pointer-events-none"
                    style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, width: `${rightPct}%` }}
                  >
                    <span className="px-1 py-0.5 rounded bg-blue-600 text-[9px] font-bold text-white rotate-90 whitespace-nowrap shadow-sm">
                      R {rightMm}mm
                    </span>
                  </div>
                )}

                <div
                  className="absolute border border-blue-500/70 bg-blue-100/20 flex flex-col items-center justify-center text-center px-3 pointer-events-none"
                  style={{
                    top: `${previewPaper === 'letterhead' ? topPct : 4}%`,
                    bottom: `${previewPaper === 'letterhead' ? bottomPct : 4}%`,
                    left: `${previewPaper === 'letterhead' ? leftPct : 4}%`,
                    right: `${previewPaper === 'letterhead' ? rightPct : 4}%`,
                  }}
                >
                  <span className="px-2.5 py-1 rounded-md bg-white/85 text-xs font-bold text-blue-900 shadow-sm">
                    Printable Report Area ({draft.paperSize || 'A4'})
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <ScaledA4Frame
              html={liveSheetHtml}
              pageWidthMm={pageWidthMm}
              pageHeightMm={pageHeightMm}
              title="Page Setup Live Preview"
            />
          )}

          <p className="text-[11px] text-slate-500 text-center">
            Blue shaded borders show your print margins. Reference image is hidden automatically when printing on pre-printed paper and displayed on patient QR scans.
          </p>
        </div>
      </div>
    </div>
  );
}
