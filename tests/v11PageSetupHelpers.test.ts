import { describe, expect, it } from 'vitest';
import {
  clampFontSizePt,
  clampMarginMm,
  clampWatermarkOpacity,
  clampZoomPercent,
  getSamplePreviewVisit,
  SAMPLE_PREVIEW_VISIT,
  ZOOM_LEVELS,
} from '../src/lib/pageSetupPreview';

describe('v1.1 Page Setup & Print Preview helpers', () => {
  it('provides a realistic sample preview visit with multi-parameter tests and draft toggle', () => {
    expect(SAMPLE_PREVIEW_VISIT.visitTests.length).toBeGreaterThanOrEqual(2);
    expect(SAMPLE_PREVIEW_VISIT.visitTests[0].results.length).toBeGreaterThanOrEqual(3);

    const draft = getSamplePreviewVisit(true);
    expect(draft.visitTests.every((t) => !t.approved)).toBe(true);

    const approved = getSamplePreviewVisit(false);
    expect(approved.visitTests.every((t) => t.approved)).toBe(true);
  });

  it('clamps margins, font sizes, watermark opacity, and preview zoom safely', () => {
    expect(clampMarginMm(-5)).toBe(0);
    expect(clampMarginMm(200)).toBe(120);
    expect(clampMarginMm(24)).toBe(24);

    expect(clampFontSizePt(4)).toBe(8);
    expect(clampFontSizePt(24)).toBe(14);
    expect(clampFontSizePt(11)).toBe(11);

    expect(clampWatermarkOpacity(0)).toBe(0.03);
    expect(clampWatermarkOpacity(0.9)).toBe(0.25);
    expect(clampWatermarkOpacity(0.1)).toBe(0.1);

    expect(ZOOM_LEVELS).toEqual([75, 100, 125, 150]);
    expect(clampZoomPercent(50)).toBe(75);
    expect(clampZoomPercent(200)).toBe(150);
    expect(clampZoomPercent(125)).toBe(125);
  });
});
