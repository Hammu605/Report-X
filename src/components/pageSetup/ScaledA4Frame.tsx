import { useEffect, useRef, useState } from 'react';

interface ScaledA4FrameProps {
  html: string;
  pageWidthMm: number;
  pageHeightMm: number;
  title?: string;
}

/**
 * Renders an HTML print document at its real paper pixel dimensions (e.g. A4 794×1123px)
 * and cleanly scales it with CSS transform to fit the available preview container.
 */
export default function ScaledA4Frame({
  html,
  pageWidthMm,
  pageHeightMm,
  title = 'Page Setup Live Preview',
}: ScaledA4FrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(480);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 60) setContainerWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Convert physical mm to 96dpi pixels (1 inch = 25.4mm)
  const docWidthPx = Math.round((pageWidthMm / 25.4) * 96);
  const docHeightPx = Math.round((pageHeightMm / 25.4) * 96);
  const usableWidth = Math.max(200, containerWidth - 20);
  const scale = Math.min(1, usableWidth / docWidthPx);
  const scaledW = Math.round(docWidthPx * scale);
  const scaledH = Math.round(docHeightPx * scale);

  return (
    <div
      ref={containerRef}
      className="w-full rounded-xl border border-slate-300 bg-slate-200/80 p-2.5 flex justify-center overflow-auto"
    >
      <div
        className="relative bg-white shadow-xl rounded-sm overflow-hidden shrink-0 border border-slate-300/80"
        style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
      >
        <iframe
          title={title}
          srcDoc={html}
          className="border-0 bg-white block"
          style={{
            width: `${docWidthPx}px`,
            height: `${docHeightPx}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        />
      </div>
    </div>
  );
}
