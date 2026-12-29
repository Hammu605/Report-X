import { evaluateDerivedParameters, evaluateResultFlag } from '../shared/calculations';
import { QR_PORTAL_BASE_URL } from '../shared/firebaseConfig';
import { parseShareMessageTemplates, renderShareTemplate } from '../shared/partnerPricing';
import type { VisitTestDetail } from '../shared/types';

export const DEFAULT_MARK_ALL_COMPLETE = false;

export type PatientColumnKey =
  | 'uid'
  | 'name'
  | 'ageGender'
  | 'refBy'
  | 'tests'
  | 'status'
  | 'due'
  | 'date';

export const DEFAULT_PATIENT_COLUMNS: Record<PatientColumnKey, boolean> = {
  uid: true,
  name: true,
  ageGender: true,
  refBy: true,
  tests: true,
  status: true,
  due: true,
  date: true,
};

export function toggleColumnVisibility(
  cols: Record<PatientColumnKey, boolean>,
  key: PatientColumnKey,
): Record<PatientColumnKey, boolean> {
  const next = { ...cols, [key]: !cols[key] };
  if (!Object.values(next).some(Boolean)) {
    return cols;
  }
  return next;
}

export function clampVisitDiscount(discount: number, subtotal: number, itemDiscounts: number): number {
  const maxDiscount = Math.max(0, (Number(subtotal) || 0) - (Number(itemDiscounts) || 0));
  const safe = Math.max(0, Number(discount) || 0);
  return Math.min(maxDiscount, safe);
}

export function buildTrendAxisSlots(
  trends: Array<{ label: string; registrations: number; completed: number }>,
): Array<{ label: string; registrations: number; completed: number; regHeightPct: number; compHeightPct: number }> {
  const maxVal = Math.max(
    1,
    ...trends.flatMap((t) => [Number(t.registrations) || 0, Number(t.completed) || 0]),
  );
  return trends.map((t) => {
    const reg = Number(t.registrations) || 0;
    const comp = Number(t.completed) || 0;
    return {
      label: t.label,
      registrations: reg,
      completed: comp,
      regHeightPct: reg <= 0 ? 0 : Math.round((reg / maxVal) * 100),
      compHeightPct: comp <= 0 ? 0 : Math.round((comp / maxVal) * 100),
    };
  });
}

export function buildWhatsAppReportMessage(
  patient: { title?: string; fullName: string; uid: string; invoiceNo: string },
  labName: string,
  shareTemplatesJson?: string,
  extra?: {
    reportToken?: string;
    tests?: string;
    total?: string;
    paid?: string;
    balance?: string;
  },
): string {
  const fullName = `${patient.title ? `${patient.title} ` : ''}${patient.fullName}`.trim();
  if (shareTemplatesJson) {
    const tpls = parseShareMessageTemplates(shareTemplatesJson);
    const reportUrl = extra?.reportToken
      ? `${QR_PORTAL_BASE_URL}/?t=${encodeURIComponent(extra.reportToken)}`
      : QR_PORTAL_BASE_URL;
    return renderShareTemplate(tpls.whatsappReport, {
      patientName: fullName,
      uid: patient.uid,
      invoiceNo: patient.invoiceNo,
      labName,
      tests: extra?.tests ?? 'Diagnostic Tests',
      reportUrl,
      total: extra?.total ?? '',
      paid: extra?.paid ?? '',
      balance: extra?.balance ?? '',
    });
  }
  return `Hello ${fullName}, your lab report from ${labName} (UID: ${patient.uid}, Invoice: ${patient.invoiceNo}) is ready. Please find the attached PDF.`;
}

export function computeFillProgress(tests: Pick<VisitTestDetail, 'results'>[]): {
  filled: number;
  total: number;
  percent: number;
} {
  let filled = 0;
  let total = 0;
  for (const t of tests) {
    for (const r of t.results) {
      if (r.isSectionLabel) continue;
      total++;
      if ((r.value ?? '').trim() !== '') filled++;
    }
  }
  const percent = total === 0 ? 0 : Math.round((filled / total) * 100);
  return { filled, total, percent };
}

export function applyDerivedAndFlags(vt: VisitTestDetail): VisitTestDetail {
  const valuesByCode: Record<string, string> = {};
  const paramsForDerived: Array<{ id: string; code: string; formula: string; formulaDecimals?: number | null }> = [];

  for (const r of vt.results) {
    if (r.isSectionLabel) continue;
    valuesByCode[r.parameterCode] = r.value ?? '';
    paramsForDerived.push({
      id: r.id,
      code: r.parameterCode,
      formula: r.formula ?? '',
      formulaDecimals: r.formulaDecimals ?? null,
    });
  }

  const derived = evaluateDerivedParameters(paramsForDerived, valuesByCode);

  const nextResults = vt.results.map((r) => {
    if (r.isSectionLabel) {
      return { ...r, value: '', flag: 'normal' as const };
    }
    const val = r.formula?.trim() ? (derived[r.parameterCode] ?? '') : (r.value ?? '');
    const flag = evaluateResultFlag(val, {
      low: r.refLow ?? undefined,
      high: r.refHigh ?? undefined,
    });
    return { ...r, value: val, flag };
  });

  return { ...vt, results: nextResults };
}
