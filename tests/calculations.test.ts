import { describe, expect, it } from 'vitest';
import {
  ageToDays,
  calculateVisitTotals,
  evaluateDerivedParameters,
  evaluateResultFlag,
  resolveReferenceRange,
  validateDlcSum,
} from '../src/shared/calculations';

describe('age and reference range resolution', () => {
  const ranges = [
    { id: '1', parameterId: 'hb', gender: 'Any' as const, ageMinDays: 0, ageMaxDays: 28, low: 14, high: 24, displayText: '14.0 - 24.0' },
    { id: '2', parameterId: 'hb', gender: 'Male' as const, ageMinDays: 4380, ageMaxDays: 40000, low: 13, high: 17, displayText: '13.0 - 17.0' },
    { id: '3', parameterId: 'hb', gender: 'Female' as const, ageMinDays: 4380, ageMaxDays: 40000, low: 12, high: 15, displayText: '12.0 - 15.0' },
  ];

  it('matches neonate age in days and adult gender bracket', () => {
    expect(ageToDays(5, 'Days')).toBe(5);
    expect(ageToDays(6, 'Months')).toBe(180);
    expect(resolveReferenceRange(ranges, 5, 'Male').high).toBe(24);
    expect(resolveReferenceRange(ranges, ageToDays(23, 'Years'), 'Female').high).toBe(15);
  });

  it('evaluates numeric flags and treats qualitative/empty values as normal', () => {
    expect(evaluateResultFlag('11.2', { low: 12, high: 15 })).toBe('low');
    expect(evaluateResultFlag('16.4', { low: 12, high: 15 })).toBe('high');
    expect(evaluateResultFlag('Positive', { low: 12, high: 15 })).toBe('normal');
    expect(evaluateResultFlag('', { low: 12, high: 15 })).toBe('normal');
  });
});

describe('derived formulas, DLC sum & billing math', () => {
  it('computes derived formulas and returns empty string on missing/zero-denominator operands', () => {
    const params = [
      { id: 'p1', code: 'TBIL', formula: '' },
      { id: 'p2', code: 'DBIL', formula: '' },
      { id: 'p3', code: 'IBIL', formula: 'TBIL - DBIL' },
      { id: 'p4', code: 'ALB', formula: '' },
      { id: 'p5', code: 'GLOB', formula: '' },
      { id: 'p6', code: 'AGR', formula: 'ALB / GLOB' },
    ] as any[];

    expect(evaluateDerivedParameters(params, { TBIL: '2.4', DBIL: '0.6', ALB: '4.0', GLOB: '0' })).toEqual({
      IBIL: '1.8',
      AGR: '',
    });
    expect(evaluateDerivedParameters(params, { TBIL: '2.4', DBIL: '' })).toEqual({
      IBIL: '',
      AGR: '',
    });
  });

  it('flags DLC sum != 100 when all 5 DLC fields have numeric values', () => {
    const dlc = ['NEUT', 'LYMPH', 'MONO', 'EOS', 'BASO'].map((c, i) => ({ id: String(i), code: c, name: c })) as any[];
    expect(validateDlcSum(dlc, { '0': '60', '1': '30', '2': '5', '3': '4', '4': '1' })).toEqual({ active: true, sum: 100, valid: true });
    expect(validateDlcSum(dlc, { '0': '60', '1': '35', '2': '5', '3': '4', '4': '1' })).toEqual({ active: true, sum: 105, valid: false });
  });

  it('calculates visit totals with item discounts, visit discount, split payments, and refunds', () => {
    const totals = calculateVisitTotals(
      [{ unitPrice: 500, itemDiscount: 50 }, { unitPrice: 300, itemDiscount: 0 }],
      50,
      [{ amount: 400, isRefund: false }, { amount: 200, isRefund: false }, { amount: 100, isRefund: true }],
    );
    expect(totals).toEqual({ subtotal: 800, itemDiscounts: 50, visitDiscount: 50, taxAmount: 0, total: 700, paidAmount: 500, balance: 200 });
  });
});
