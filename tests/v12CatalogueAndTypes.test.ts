import { describe, expect, it } from 'vitest';
import { formatAbnormalDisplay } from '../src/shared/calculations';
import { SEED_TEST_GROUPS, SEED_TEST_PACKAGES } from '../src/shared/seedTests';

describe('v1.2 comprehensive test catalogue and abnormal typography formatter', () => {
  it('provides at least 100 unique Indian pathology test groups and 5 packages', () => {
    expect(SEED_TEST_GROUPS.length).toBeGreaterThanOrEqual(100);
    expect(SEED_TEST_PACKAGES.length).toBeGreaterThanOrEqual(5);

    const groupCodes = new Set<string>();
    for (const g of SEED_TEST_GROUPS) {
      expect(groupCodes.has(g.code)).toBe(false);
      groupCodes.add(g.code);
      if (g.reportType === 'PLAIN_TEXT') {
        expect((g.defaultPlainText ?? '').trim().length).toBeGreaterThanOrEqual(10);
      } else {
        expect(g.parameters.length).toBeGreaterThanOrEqual(1);
      }
      const paramCodes = new Set<string>();
      for (const p of g.parameters) {
        expect(paramCodes.has(p.code)).toBe(false);
        paramCodes.add(p.code);
      }
    }

    for (const pkg of SEED_TEST_PACKAGES) {
      expect(pkg.groupCodes.length).toBeGreaterThanOrEqual(1);
      for (const code of pkg.groupCodes) {
        expect(groupCodes.has(code), `Package ${pkg.code} references unknown code ${code}`).toBe(true);
      }
    }
  });

  it('formats abnormal values according to Reportify Pro typography options', () => {
    const highRedArrow = formatAbnormalDisplay('high', 'bold-underline', 'arrows', 'red-blue');
    expect(highRedArrow.symbol).toBe('↑');
    expect(highRedArrow.color).toBe('#dc2626');
    expect(highRedArrow.fontWeight).toBe('800');
    expect(highRedArrow.textDecoration).toBe('underline');

    const lowBlueTriangle = formatAbnormalDisplay('low', 'bold', 'triangles', 'red-blue');
    expect(lowBlueTriangle.symbol).toBe('▼');
    expect(lowBlueTriangle.color).toBe('#2563eb');
    expect(lowBlueTriangle.fontWeight).toBe('800');

    const normal = formatAbnormalDisplay('normal', 'bold', 'arrows', 'red-blue');
    expect(normal.symbol).toBe('');
    expect(normal.fontWeight).toBe('400');
  });
});
