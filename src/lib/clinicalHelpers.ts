import { evaluateDerivedParameters, evaluateResultFlag } from '../shared/calculations';
import type { VisitTestDetail } from '../shared/types';

export const DEFAULT_MARK_ALL_COMPLETE = false;

export function computeFillProgress(tests: Pick<VisitTestDetail, 'results'>[]): {
  filled: number;
  total: number;
  percent: number;
} {
  let filled = 0;
  let total = 0;
  for (const t of tests) {
    for (const r of t.results) {
      total++;
      if ((r.value ?? '').trim() !== '') filled++;
    }
  }
  const percent = total === 0 ? 0 : Math.round((filled / total) * 100);
  return { filled, total, percent };
}

export function applyDerivedAndFlags(vt: VisitTestDetail): VisitTestDetail {
  const valuesByCode: Record<string, string> = {};
  const paramsForDerived: Array<{ id: string; code: string; formula: string }> = [];

  for (const r of vt.results) {
    valuesByCode[r.parameterCode] = r.value ?? '';
    paramsForDerived.push({ id: r.id, code: r.parameterCode, formula: r.formula ?? '' });
  }

  const derived = evaluateDerivedParameters(paramsForDerived, valuesByCode);

  const nextResults = vt.results.map((r) => {
    const val = r.formula?.trim() ? (derived[r.parameterCode] ?? '') : (r.value ?? '');
    const flag = evaluateResultFlag(val, {
      low: r.refLow ?? undefined,
      high: r.refHigh ?? undefined,
    });
    return { ...r, value: val, flag };
  });

  return { ...vt, results: nextResults };
}
