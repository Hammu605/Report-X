import { describe, expect, it } from 'vitest';
import { applyDerivedAndFlags, computeFillProgress } from '../src/lib/clinicalHelpers';

describe('clinical workflow helpers', () => {
  it('computes fill progress across visit tests', () => {
    const progress = computeFillProgress([
      {
        results: [{ value: '12' }, { value: '' }],
      },
      {
        results: [{ value: '14' }],
      },
    ] as any[]);
    expect(progress).toEqual({ filled: 2, total: 3, percent: 67 });
  });

  it('recomputes derived parameters and flags synchronously', () => {
    const vt = {
      id: 'vt1',
      results: [
        { id: 'r1', parameterCode: 'TBIL', formula: '', value: '2.4', flag: 'normal', refLow: 0.2, refHigh: 1.2 },
        { id: 'r2', parameterCode: 'DBIL', formula: '', value: '0.4', flag: 'normal', refLow: 0.0, refHigh: 0.3 },
        { id: 'r3', parameterCode: 'IBIL', formula: 'TBIL - DBIL', value: '', flag: 'normal', refLow: 0.1, refHigh: 0.9 },
      ],
    } as any;

    const updated = applyDerivedAndFlags(vt);
    expect(updated.results.find((r) => r.parameterCode === 'TBIL')?.flag).toBe('high');
    expect(updated.results.find((r) => r.parameterCode === 'IBIL')?.value).toBe('2');
    expect(updated.results.find((r) => r.parameterCode === 'IBIL')?.flag).toBe('high');
  });
});
