import { describe, expect, it } from 'vitest';
import {
  evaluateWestgardFlag,
  resolveReferenceRange,
  sanitizeFilename,
} from '../src/shared/calculations';
import { SEED_TEST_GROUPS } from '../src/shared/seedTests';

describe('v1.1 calculations and expanded seeds', () => {
  it('breaks reference range ties by narrowest age span over broad gender match', () => {
    const ranges = [
      { id: 'broad', parameterId: 'hb', gender: 'Male' as const, ageMinDays: 0, ageMaxDays: 45000, low: 13, high: 17, displayText: '13 - 17' },
      { id: 'neonate', parameterId: 'hb', gender: 'Any' as const, ageMinDays: 0, ageMaxDays: 28, low: 14, high: 24, displayText: '14 - 24' },
    ];
    const resolved = resolveReferenceRange(ranges, 5, 'Male');
    expect(resolved.high).toBe(24);
  });

  it('sanitizes Windows-reserved characters in PDF/WhatsApp filenames', () => {
    expect(sanitizeFilename('Mrs. A/B:C*D? <test>|name')).toBe('Mrs._A_B_C_D_test_name');
    expect(sanitizeFilename('   ')).toBe('report');
  });

  it('evaluates Westgard 1-2s and 1-3s QC flags', () => {
    expect(evaluateWestgardFlag(100, 100, 5)).toBe('in_control');
    expect(evaluateWestgardFlag(111, 100, 5)).toBe('warning_2s');
    expect(evaluateWestgardFlag(116, 100, 5)).toBe('reject_3s');
    expect(evaluateWestgardFlag(84, 100, 5)).toBe('reject_3s');
  });

  it('seeds at least 36 unique Indian pathology test groups including expanded tests', () => {
    expect(SEED_TEST_GROUPS.length).toBeGreaterThanOrEqual(36);
    const codes = SEED_TEST_GROUPS.map((g) => g.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(expect.arrayContaining(['RAF101', 'HIV101', 'VITD101', 'UPT101', 'SEMEN101']));
  });
});
