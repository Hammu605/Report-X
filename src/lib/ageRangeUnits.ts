import type { AgeUnit, QcEntry } from '../shared/types';

export function displayAgeUnitToDays(value: number, unit: AgeUnit): number {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  if (unit === 'Days') return Math.round(safe);
  if (unit === 'Months') return Math.round(safe * 30);
  return Math.round(safe * 365);
}

export function daysToDisplayAgeUnit(days: number): { value: number; unit: AgeUnit } {
  const safe = Number.isFinite(days) && days >= 0 ? Math.round(days) : 0;
  if (safe === 0) return { value: 0, unit: 'Days' };
  if (safe >= 365 && safe % 365 === 0) {
    return { value: safe / 365, unit: 'Years' };
  }
  if (safe >= 30 && safe % 30 === 0) {
    return { value: safe / 30, unit: 'Months' };
  }
  return { value: safe, unit: 'Days' };
}

export interface LeveyPoint {
  entry: QcEntry;
  x: number;
  y: number;
  clampedZ: number;
}

export function computeLeveyJenningsPoints(
  entries: QcEntry[],
  width: number,
  height: number,
  padX = 40,
  padY = 16,
): LeveyPoint[] {
  if (entries.length === 0) return [];
  const innerW = Math.max(10, width - padX * 2);
  const innerH = Math.max(10, height - padY * 2);
  const midY = height / 2;
  const maxSdBand = 4;

  return entries.map((entry, idx) => {
    const x =
      entries.length === 1
        ? width / 2
        : padX + (idx / (entries.length - 1)) * innerW;
    const clampedZ = Math.max(-maxSdBand, Math.min(maxSdBand, Number(entry.zScore) || 0));
    // Zero SD sits at center; +4SD at top padY, -4SD at height-padY
    const halfSpan = entries.length === 1 ? height / 2 : innerH / 2;
    const rawY = midY - (clampedZ / maxSdBand) * halfSpan;
    const y = Math.max(0, Math.min(height, Math.round(rawY * 100) / 100));
    return {
      entry,
      x: Math.round(x * 100) / 100,
      y,
      clampedZ,
    };
  });
}
