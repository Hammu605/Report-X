interface PartnerLetterheadPreviewProps {
  letterheadDataUrl?: string;
  activeFileName?: string;
  activeFileMimeType?: string;
  headerCm: number;
  footerCm: number;
  partnerName?: string;
}

export default function PartnerLetterheadPreview({
  letterheadDataUrl,
  activeFileName,
  activeFileMimeType,
  headerCm,
  footerCm,
  partnerName,
}: PartnerLetterheadPreviewProps) {
  const pageHeightCm = 29.7;
  const topPct = Math.min(42, Math.max(0, (headerCm / pageHeightCm) * 100));
  const bottomPct = Math.min(40, Math.max(0, (footerCm / pageHeightCm) * 100));
  const isPdfActive = activeFileMimeType === 'application/pdf' || (!letterheadDataUrl && Boolean(activeFileName));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
        <span>Live Letterhead Preview (A4 21 × 29.7 cm)</span>
        <span className="text-slate-400">
          Header {headerCm.toFixed(1)}cm • Footer {footerCm.toFixed(1)}cm
        </span>
      </div>
      <div
        className="relative w-full mx-auto bg-white border border-slate-300 rounded-lg overflow-hidden shadow-inner"
        style={{ aspectRatio: '210 / 297', maxWidth: '240px' }}
      >
        {letterheadDataUrl && (
          <img
            src={letterheadDataUrl}
            alt={partnerName || 'Partner Letterhead'}
            className="absolute inset-0 w-full h-full object-fill pointer-events-none"
          />
        )}
        {!letterheadDataUrl && isPdfActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-rose-50/70 px-3 text-center">
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">PDF TEMPLATE</span>
            <span className="text-[10px] text-slate-700 font-medium mt-1 truncate max-w-full">{activeFileName}</span>
          </div>
        )}

        {topPct > 0 && (
          <div
            className="absolute top-0 left-0 right-0 bg-blue-500/15 border-b border-blue-500/70 flex items-center justify-center"
            style={{ height: `${topPct}%` }}
          >
            <span className="px-1.5 py-0.5 rounded bg-white/90 text-[9px] font-bold text-blue-700">
              HEADER ({headerCm.toFixed(1)}cm)
            </span>
          </div>
        )}

        <div
          className="absolute left-[4%] right-[4%] border border-dashed border-slate-400/90 bg-slate-200/80 flex flex-col items-center justify-center text-center px-2"
          style={{
            top: `${topPct}%`,
            bottom: `${bottomPct}%`,
          }}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700">
            Content Area
          </span>
          {partnerName && (
            <span className="text-[9px] text-slate-500 truncate max-w-full mt-0.5">{partnerName}</span>
          )}
        </div>

        {bottomPct > 0 && (
          <div
            className="absolute bottom-0 left-0 right-0 bg-emerald-500/15 border-t border-emerald-500/70 flex items-center justify-center"
            style={{ height: `${bottomPct}%` }}
          >
            <span className="px-1.5 py-0.5 rounded bg-white/90 text-[9px] font-bold text-emerald-700">
              FOOTER ({footerCm.toFixed(1)}cm)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
