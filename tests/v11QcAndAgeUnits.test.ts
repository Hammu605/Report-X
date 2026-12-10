import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeLeveyJenningsPoints,
  daysToDisplayAgeUnit,
  displayAgeUnitToDays,
} from '../src/lib/ageRangeUnits';

describe('v1.1 age-unit conversion, QC Levey-Jennings chart math, and release config', () => {
  it('converts between days and intuitive Days/Months/Years without precision loss', () => {
    expect(displayAgeUnitToDays(28, 'Days')).toBe(28);
    expect(displayAgeUnitToDays(6, 'Months')).toBe(180);
    expect(displayAgeUnitToDays(18, 'Years')).toBe(6570);

    expect(daysToDisplayAgeUnit(28)).toEqual({ value: 28, unit: 'Days' });
    expect(daysToDisplayAgeUnit(180)).toEqual({ value: 6, unit: 'Months' });
    expect(daysToDisplayAgeUnit(6570)).toEqual({ value: 18, unit: 'Years' });
    expect(daysToDisplayAgeUnit(0)).toEqual({ value: 0, unit: 'Days' });
  });

  it('computes SVG Levey-Jennings coordinates clamped within +-4 SD bands', () => {
    const pts = computeLeveyJenningsPoints(
      [
        { id: '1', controlId: 'c1', measuredValue: 100, zScore: 0, status: 'in_control', runDate: '2026-12-01', note: '', createdAt: '' },
        { id: '2', controlId: 'c1', measuredValue: 110, zScore: 2, status: 'warning_2s', runDate: '2026-12-02', note: '', createdAt: '' },
        { id: '3', controlId: 'c1', measuredValue: 130, zScore: 6, status: 'reject_3s', runDate: '2026-12-03', note: '', createdAt: '' },
      ],
      600,
      200,
    );
    expect(pts.length).toBe(3);
    expect(pts[0].y).toBe(100); // z=0 at center midline
    expect(pts[1].y).toBeLessThan(pts[0].y); // +2SD above center
    expect(pts[2].y).toBeGreaterThanOrEqual(0); // +6SD clamped within chart top
  });

  it('sets package.json version to 1.1.0 and pins CI pnpm version to >= 10.28.0', () => {
    const root = path.resolve(__dirname, '..');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const wf = fs.readFileSync(path.join(root, '.github/workflows/build-windows-exe.yml'), 'utf8');

    expect(pkg.version).toBe('1.1.0');
    expect(wf).toContain('10.28.0');
  });
});
