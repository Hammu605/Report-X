import type {
  AbnormalColorScheme,
  AbnormalSymbolStyle,
  AbnormalValueStyle,
  AgeUnit,
  BillingLineInput,
  Gender,
  ParameterReferenceRange,
  PaymentInput,
  ResultFlag,
  TaxMode,
  TestParameter,
  VisitTotals,
  WestgardStatus,
} from './types';

export function formatAbnormalDisplay(
  flag: ResultFlag,
  style: AbnormalValueStyle = 'bold',
  symbolStyle: AbnormalSymbolStyle = 'letters',
  colorScheme: AbnormalColorScheme = 'red-blue',
): { symbol: string; color: string; fontWeight: string; textDecoration: string } {
  if (flag === 'normal') {
    return { symbol: '', color: '#000000', fontWeight: '400', textDecoration: 'none' };
  }
  const isHigh = flag === 'high';
  let symbol = '';
  if (symbolStyle === 'arrows') symbol = isHigh ? '↑' : '↓';
  else if (symbolStyle === 'letters') symbol = isHigh ? '[H]' : '[L]';
  else if (symbolStyle === 'triangles') symbol = isHigh ? '▲' : '▼';

  let color = '#000000';
  if (colorScheme === 'red-blue') color = isHigh ? '#dc2626' : '#2563eb';
  else if (colorScheme === 'red') color = '#dc2626';
  else if (colorScheme === 'red-green') color = isHigh ? '#dc2626' : '#16a34a';

  const fontWeight = style === 'bold' || style === 'bold-underline' ? '800' : '400';
  const textDecoration = style === 'underline' || style === 'bold-underline' ? 'underline' : 'none';
  return { symbol, color, fontWeight, textDecoration };
}

export function sanitizeFilename(raw: string): string {
  const cleaned = (raw ?? '')
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_\s.]+|[_\s.]+$/g, '');
  return cleaned || 'report';
}

export function evaluateWestgardFlag(value: number, mean: number, sd: number): WestgardStatus {
  if (!Number.isFinite(value) || !Number.isFinite(mean) || !Number.isFinite(sd) || sd <= 0) {
    return 'in_control';
  }
  const z = Math.abs((value - mean) / sd);
  if (z >= 3) return 'reject_3s';
  if (z >= 2) return 'warning_2s';
  return 'in_control';
}

export function ageToDays(age: number, unit: AgeUnit): number {
  const safe = Number.isFinite(age) && age > 0 ? age : 0;
  if (unit === 'Days') return Math.round(safe);
  if (unit === 'Months') return Math.round(safe * 30);
  return Math.round(safe * 365);
}

export function resolveReferenceRange(
  ranges: ParameterReferenceRange[],
  ageDays: number,
  gender: Gender,
): { low?: number; high?: number; text: string } {
  if (!ranges || ranges.length === 0) {
    return { text: '' };
  }

  const matchesAge = ranges.filter((r) => ageDays >= r.ageMinDays && ageDays <= r.ageMaxDays);
  const pool = matchesAge.length > 0 ? matchesAge : ranges;

  const sortedPool = [...pool].sort(
    (a, b) => (a.ageMaxDays - a.ageMinDays) - (b.ageMaxDays - b.ageMinDays),
  );
  const minSpan = sortedPool[0].ageMaxDays - sortedPool[0].ageMinDays;
  const narrowestPool = sortedPool.filter((r) => (r.ageMaxDays - r.ageMinDays) === minSpan);

  const exactGender = narrowestPool.find((r) => r.gender === gender);
  const anyGender = narrowestPool.find((r) => r.gender === 'Any');
  const chosen = exactGender ?? anyGender ?? narrowestPool[0];

  const low = chosen.low ?? undefined;
  const high = chosen.high ?? undefined;
  let text = chosen.displayText?.trim() ?? '';
  if (!text && low !== undefined && high !== undefined) {
    text = `${low} - ${high}`;
  } else if (!text && low !== undefined) {
    text = `>= ${low}`;
  } else if (!text && high !== undefined) {
    text = `<= ${high}`;
  }
  return { low, high, text };
}

export function evaluateResultFlag(
  value: string,
  range: { low?: number; high?: number },
): ResultFlag {
  const trimmed = value.trim();
  if (!trimmed) return 'normal';
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return 'normal';
  if (range.low !== undefined && range.low !== null && num < range.low) return 'low';
  if (range.high !== undefined && range.high !== null && num > range.high) return 'high';
  return 'normal';
}

function evaluateArithmeticExpression(expr: string, scope: Record<string, number>): number | null {
  const tokens = expr.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) {
    return null;
  }

  let pos = 0;

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens!.length && (tokens![pos] === '+' || tokens![pos] === '-')) {
      const op = tokens![pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens!.length && (tokens![pos] === '*' || tokens![pos] === '/')) {
      const op = tokens![pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    if (pos >= tokens!.length) return null;
    const tok = tokens![pos++];
    if (tok === '-') {
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (tok === '(') {
      const inner = parseExpression();
      if (tokens![pos] !== ')') return null;
      pos++;
      return inner;
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return Number(tok);
    }
    if (Object.prototype.hasOwnProperty.call(scope, tok)) {
      return scope[tok];
    }
    return null;
  }

  const res = parseExpression();
  if (res === null || pos !== tokens.length || !Number.isFinite(res)) {
    return null;
  }
  return res;
}

export function evaluateFormulaPreview(
  formula: string,
  valuesByCode: Record<string, string | number>,
  decimals?: number | null,
): string | null {
  const clean = (formula ?? '').trim();
  if (!clean) return null;
  const numericScope: Record<string, number> = {};
  for (const [k, v] of Object.entries(valuesByCode)) {
    const trimmed = String(v ?? '').trim();
    if (trimmed === '') continue;
    const num = Number(trimmed);
    if (Number.isFinite(num)) numericScope[k] = num;
  }
  const result = evaluateArithmeticExpression(clean, numericScope);
  if (result === null) return null;
  if (decimals === 0 || decimals === 1 || decimals === 2 || decimals === 3) {
    return result.toFixed(decimals);
  }
  const rounded = Math.round(result * 100) / 100;
  return String(rounded);
}

export function evaluateDerivedParameters(
  params: Pick<TestParameter, 'id' | 'code' | 'formula' | 'formulaDecimals'>[],
  valuesByCode: Record<string, string>,
): Record<string, string> {
  const numericScope: Record<string, number> = {};
  for (const [k, v] of Object.entries(valuesByCode)) {
    const trimmed = (v ?? '').trim();
    if (trimmed !== '') {
      const num = Number(trimmed);
      if (Number.isFinite(num)) {
        numericScope[k] = num;
      }
    }
  }

  const derived: Record<string, string> = {};
  for (let pass = 0; pass < 3; pass++) {
    for (const p of params) {
      if (!p.formula || !p.formula.trim()) continue;
      const result = evaluateArithmeticExpression(p.formula.trim(), numericScope);
      if (result === null) {
        derived[p.code] = '';
        delete numericScope[p.code];
      } else {
        const d = p.formulaDecimals;
        if (d === 0 || d === 1 || d === 2 || d === 3) {
          const fixed = result.toFixed(d);
          derived[p.code] = fixed;
          numericScope[p.code] = Number(fixed);
        } else {
          const rounded = Math.round(result * 100) / 100;
          const formatted = Number.isInteger(rounded) ? String(rounded) : String(rounded);
          derived[p.code] = formatted;
          numericScope[p.code] = rounded;
        }
      }
    }
  }
  return derived;
}

const DLC_CODES = ['NEUT', 'LYMPH', 'MONO', 'EOS', 'BASO'];

export function validateDlcSum(
  params: Pick<TestParameter, 'id' | 'code' | 'name'>[],
  valuesById: Record<string, string>,
): { active: boolean; sum: number; valid: boolean } {
  const dlcParams = params.filter((p) => DLC_CODES.includes(p.code.toUpperCase()));
  if (dlcParams.length < 4) {
    return { active: false, sum: 0, valid: true };
  }

  let filledCount = 0;
  let sum = 0;
  for (const p of dlcParams) {
    const raw = (valuesById[p.id] ?? '').trim();
    if (raw === '') continue;
    const num = Number(raw);
    if (!Number.isFinite(num)) continue;
    filledCount++;
    sum += num;
  }

  if (filledCount < dlcParams.length) {
    return { active: false, sum: Math.round(sum * 100) / 100, valid: true };
  }
  const rounded = Math.round(sum * 100) / 100;
  return { active: true, sum: rounded, valid: Math.abs(rounded - 100) < 0.01 };
}

export function calculateVisitTotals(
  items: BillingLineInput[],
  visitDiscount: number,
  payments: PaymentInput[],
  taxConfig?: { taxMode?: TaxMode; taxPercent?: number },
): VisitTotals {
  let subtotal = 0;
  let itemDiscounts = 0;
  for (const item of items) {
    const price = Math.max(0, Number(item.unitPrice) || 0);
    const disc = Math.min(price, Math.max(0, Number(item.itemDiscount) || 0));
    subtotal += price;
    itemDiscounts += disc;
  }
  const afterItemDiscounts = Math.max(0, subtotal - itemDiscounts);
  const safeVisitDiscount = Math.min(afterItemDiscounts, Math.max(0, Number(visitDiscount) || 0));
  const netTaxable = Math.max(0, Math.round((afterItemDiscounts - safeVisitDiscount) * 100) / 100);

  const taxMode: TaxMode = taxConfig?.taxMode ?? 'exempt';
  const gstPct = Math.max(0, Math.min(100, Number(taxConfig?.taxPercent) || 0));
  let taxAmount = 0;
  let total = netTaxable;
  if (taxMode === 'exclusive' && gstPct > 0) {
    taxAmount = Math.round(((netTaxable * gstPct) / 100) * 100) / 100;
    total = Math.round((netTaxable + taxAmount) * 100) / 100;
  } else if (taxMode === 'inclusive' && gstPct > 0) {
    const base = netTaxable / (1 + gstPct / 100);
    taxAmount = Math.round((netTaxable - base) * 100) / 100;
    total = netTaxable;
  }

  let paidAmount = 0;
  for (const p of payments) {
    const amt = Math.max(0, Number(p.amount) || 0);
    paidAmount += p.isRefund ? -amt : amt;
  }
  paidAmount = Math.max(0, Math.round(paidAmount * 100) / 100);
  const balance = Math.max(0, Math.round((total - paidAmount) * 100) / 100);

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    itemDiscounts: Math.round(itemDiscounts * 100) / 100,
    visitDiscount: Math.round(safeVisitDiscount * 100) / 100,
    taxAmount,
    total,
    paidAmount,
    balance,
  };
}
