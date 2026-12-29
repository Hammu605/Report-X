import { randomBytes, randomUUID } from 'node:crypto';
import type {
  Gender,
  ParameterReferenceRange,
  Patient,
  RecentHistoryItem,
  RecentHistoryMap,
  RecentHistoryScope,
  RefererType,
  RegisterVisitInput,
  ReportType,
  TaxMode,
  TestGroup,
  TestResultEntry,
  VisitListRow,
} from '../../../src/shared/types';
import { RECENT_HISTORY_MAX_ITEMS } from '../../../src/shared/firebaseConfig';
import { ageToDays, calculateVisitTotals, resolveReferenceRange } from '../../../src/shared/calculations';
import type { SqliteStore } from '../sqliteStore';

export interface SaveVisitResultInput {
  visitTestId: string;
  remarks?: string;
  plainTextContent?: string;
  status?: 'pending' | 'completed';
  results: Array<{
    resultId: string;
    value: string;
    note?: string;
    unit?: string;
    refDisplay?: string;
  }>;
}

export interface UpsertTestGroupInput {
  id?: string;
  code: string;
  name: string;
  nameOnReport?: string;
  reportType?: ReportType;
  defaultPlainText?: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
  defaultRemarks?: string;
  active?: boolean;
  parameters: Array<{
    id?: string;
    code: string;
    sectionHeading: string;
    name: string;
    unit: string;
    inputType: 'numeric' | 'text' | 'select';
    options: string[];
    formula: string;
    formulaDecimals?: number | null;
    isSectionLabel?: boolean;
    interpretationHtml?: string;
    method: string;
    sortOrder: number;
    ranges: Array<{
      id?: string;
      gender: 'Any' | 'Male' | 'Female' | 'Other';
      ageMinDays: number;
      ageMaxDays: number;
      low?: number | null;
      high?: number | null;
      displayText: string;
    }>;
  }>;
}

export interface UpsertPackageInput {
  id?: string;
  code: string;
  name: string;
  description: string;
  mrp: number;
  partnerPrice: number;
  groupIds: string[];
  active?: boolean;
}

export interface UpsertRefererInput {
  id?: string;
  name: string;
  refererType?: RefererType;
  phone: string;
  email?: string;
  address?: string;
  clinic: string;
  commissionPercent: number;
  notes: string;
  showNameInReport?: boolean;
  partnerPriceEnabled?: boolean;
  partnerDiscountPercent?: number;
  letterheadEnabled?: boolean;
  letterheadDataUrl?: string;
  letterheadFilesJson?: string;
  letterheadHeaderCm?: number;
  letterheadFooterCm?: number;
  partnerBookingEnabled?: boolean;
  partnerLoginEnabled?: boolean;
}

export interface JsonBackupBundle {
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export const BACKUP_TABLES = [
  'settings',
  'referers',
  'test_categories',
  'test_groups',
  'test_parameters',
  'parameter_reference_ranges',
  'test_packages',
  'package_items',
  'patients',
  'visits',
  'visit_billing_items',
  'visit_tests',
  'test_results',
  'payments',
  'audit_logs',
  'qc_controls',
  'qc_entries',
  'recent_history',
] as const;

export function generateReportToken(): string {
  // 9 random bytes -> 12 URL-safe base64url characters (72 bits entropy; non-enumerable)
  return randomBytes(9).toString('base64url');
}

export function recordRecentHistory(
  store: SqliteStore,
  scope: RecentHistoryScope,
  rawValue: string | null | undefined,
  maxItems = RECENT_HISTORY_MAX_ITEMS,
): void {
  const clean = String(rawValue ?? '').trim();
  if (!clean) return;
  if (scope === 'referred_by' && clean.toUpperCase() === 'SELF') return;

  const usedAt = new Date().toISOString();
  store.run('DELETE FROM recent_history WHERE scope = ? AND LOWER(value) = LOWER(?)', [scope, clean]);
  store.run('INSERT INTO recent_history (scope, value, used_at) VALUES (?, ?, ?)', [scope, clean, usedAt]);
  store.run(
    `DELETE FROM recent_history
     WHERE scope = ?
       AND value NOT IN (
         SELECT value FROM recent_history
         WHERE scope = ?
         ORDER BY used_at DESC, rowid DESC
         LIMIT ?
       )`,
    [scope, scope, maxItems],
  );
}

export function listRecentHistory(
  store: SqliteStore,
  scope: RecentHistoryScope,
  maxItems = RECENT_HISTORY_MAX_ITEMS,
): string[] {
  return store
    .queryAll<{ value: string }>(
      'SELECT value FROM recent_history WHERE scope = ? ORDER BY used_at DESC, rowid DESC LIMIT ?',
      [scope, maxItems],
    )
    .map((r) => String(r.value));
}

export function getRecentHistoryMap(
  store: SqliteStore,
  maxItems = RECENT_HISTORY_MAX_ITEMS,
): RecentHistoryMap {
  const scopes: RecentHistoryScope[] = [
    'referred_by',
    'doctor_name',
    'collection_slot',
    'collection_address',
    'collected_by',
    'remarks',
  ];
  const out: RecentHistoryMap = {};
  for (const scope of scopes) {
    out[scope] = store
      .queryAll<{ value: string; used_at: string }>(
        'SELECT value, used_at FROM recent_history WHERE scope = ? ORDER BY used_at DESC, rowid DESC LIMIT ?',
        [scope, maxItems],
      )
      .map((r) => ({ value: String(r.value), usedAt: String(r.used_at) }));
  }
  return out;
}

export function mergeRecentHistoryMap(
  store: SqliteStore,
  incoming: RecentHistoryMap,
  maxItems = RECENT_HISTORY_MAX_ITEMS,
): number {
  let changed = 0;
  const scopes = Object.keys(incoming) as RecentHistoryScope[];
  for (const scope of scopes) {
    const remoteItems = incoming[scope];
    if (!Array.isArray(remoteItems) || remoteItems.length === 0) continue;

    const existing = store.queryAll<{ value: string; used_at: string }>(
      'SELECT value, used_at FROM recent_history WHERE scope = ? ORDER BY used_at DESC, value ASC LIMIT ?',
      [scope, maxItems],
    );
    const mergedByKey = new Map<string, RecentHistoryItem>();
    for (const row of existing) {
      mergedByKey.set(row.value.toLowerCase(), { value: String(row.value), usedAt: String(row.used_at) });
    }
    for (const item of remoteItems) {
      const clean = String(item?.value ?? '').trim();
      if (!clean) continue;
      if (scope === 'referred_by' && clean.toUpperCase() === 'SELF') continue;
      const usedAt = String(item.usedAt || '');
      const key = clean.toLowerCase();
      const cur = mergedByKey.get(key);
      if (!cur || usedAt > cur.usedAt) {
        mergedByKey.set(key, { value: clean, usedAt });
      }
    }

    const sorted = Array.from(mergedByKey.values())
      .sort((a, b) => b.usedAt.localeCompare(a.usedAt) || a.value.localeCompare(b.value))
      .slice(0, maxItems);

    const unchanged =
      sorted.length === existing.length &&
      sorted.every(
        (s, idx) => s.value === existing[idx].value && s.usedAt === String(existing[idx].used_at),
      );
    if (unchanged) continue;

    changed += 1;
    store.run('DELETE FROM recent_history WHERE scope = ?', [scope]);
    for (const item of sorted) {
      store.run('INSERT INTO recent_history (scope, value, used_at) VALUES (?, ?, ?)', [
        scope,
        item.value,
        item.usedAt,
      ]);
    }
  }
  return changed;
}

export function toLocalIso(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function toLocalDateStr(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function computeRangeCutoff(range: '7d' | '30d' | 'all'): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 6 : 29;
  return toLocalDateStr(new Date(Date.now() - days * 86400000));
}

export function writeAuditLog(
  store: SqliteStore,
  entityType: string,
  entityId: string,
  action: string,
  summary: string,
  actor = 'Admin',
): void {
  const now = new Date().toISOString();
  store.run(
    'INSERT INTO audit_logs (id, entity_type, entity_id, action, summary, actor, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)',
    [randomUUID(), entityType, entityId, action, summary, actor, now, now],
  );
}

export function mapPatientRow(r: Record<string, unknown>): Patient {
  return {
    id: String(r.id),
    uid: String(r.uid),
    title: String(r.title ?? ''),
    fullName: String(r.full_name),
    age: Number(r.age ?? 0),
    ageUnit: String(r.age_unit ?? 'Years') as Patient['ageUnit'],
    gender: String(r.gender ?? 'Male') as Gender,
    mobile: String(r.mobile ?? ''),
    email: String(r.email ?? ''),
    address: String(r.address ?? ''),
    careOf: String(r.care_of ?? ''),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

export function mapResultRow(r: Record<string, unknown>): TestResultEntry {
  return {
    id: String(r.id),
    visitTestId: String(r.visit_test_id),
    parameterId: String(r.parameter_id),
    parameterCode: String(r.parameter_code),
    parameterName: String(r.parameter_name),
    sectionHeading: String(r.section_heading ?? ''),
    unit: String(r.unit ?? ''),
    inputType: String(r.input_type ?? 'numeric') as TestResultEntry['inputType'],
    options: JSON.parse(String(r.options_json ?? '[]')),
    formula: String(r.formula ?? ''),
    formulaDecimals: r.formula_decimals === null || r.formula_decimals === undefined ? null : Number(r.formula_decimals),
    isSectionLabel: Number(r.is_section_label ?? 0) === 1,
    interpretationHtml: String(r.interpretation_html ?? ''),
    value: String(r.value ?? ''),
    flag: String(r.flag ?? 'normal') as TestResultEntry['flag'],
    refDisplay: String(r.ref_display ?? ''),
    refLow: r.ref_low === null || r.ref_low === undefined ? null : Number(r.ref_low),
    refHigh: r.ref_high === null || r.ref_high === undefined ? null : Number(r.ref_high),
    note: String(r.note ?? ''),
    sortOrder: Number(r.sort_order ?? 0),
  };
}

export function mapVisitsToListRows(store: SqliteStore, visits: Record<string, unknown>[]): VisitListRow[] {
  return visits.map((v) => {
    const tests = store.queryAll<Record<string, unknown>>(
      'SELECT id, group_code, group_name, status, approved, sample_collected FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC',
      [String(v.id)],
    );
    const total = Number(v.total ?? 0);
    const paid = Number(v.paid_amount ?? 0);
    const mappedTests = tests.map((t) => ({
      id: String(t.id),
      code: String(t.group_code),
      name: String(t.group_name),
      status: String(t.status) as 'pending' | 'completed',
      approved: Number(t.approved ?? 0) === 1,
      sampleCollected: Number(t.sample_collected ?? 0) === 1,
    }));
    return {
      visitId: String(v.id),
      patientId: String(v.patient_id),
      uid: String(v.snap_uid),
      fullName: String(v.snap_full_name),
      title: String(v.snap_title ?? ''),
      age: Number(v.snap_age ?? 0),
      ageUnit: String(v.snap_age_unit ?? 'Years') as VisitListRow['ageUnit'],
      gender: String(v.snap_gender ?? 'Male') as Gender,
      mobile: String(v.snap_mobile ?? ''),
      refererName: String(v.referer_name ?? 'SELF'),
      invoiceNo: String(v.invoice_no),
      visitDate: String(v.visit_date),
      total,
      paidAmount: paid,
      balance: Math.max(0, Math.round((total - paid) * 100) / 100),
      status: String(v.status ?? 'pending') as VisitListRow['status'],
      allApproved: mappedTests.length > 0 && mappedTests.every((t) => t.approved),
      isHomeCollection: Number(v.is_home_collection ?? 0) === 1,
      tests: mappedTests,
    };
  });
}

export function recalculateVisitTotals(store: SqliteStore, visitId: string): void {
  const visit = store.queryOne<Record<string, unknown>>('SELECT * FROM visits WHERE id = ?', [visitId]);
  if (!visit) return;

  const items = store.queryAll<{ unit_price: number; item_discount: number }>(
    'SELECT unit_price, item_discount FROM visit_billing_items WHERE visit_id = ? AND deleted_at IS NULL',
    [visitId],
  );
  const payments = store.queryAll<{ amount: number; is_refund: number }>(
    'SELECT amount, is_refund FROM payments WHERE visit_id = ? AND deleted_at IS NULL',
    [visitId],
  );
  const totals = calculateVisitTotals(
    items.map((i) => ({ unitPrice: Number(i.unit_price), itemDiscount: Number(i.item_discount) })),
    Number(visit.discount ?? 0),
    payments.map((p) => ({ amount: Number(p.amount), isRefund: Number(p.is_refund) === 1 })),
    {
      taxMode: (String(visit.tax_mode ?? 'exempt') as TaxMode),
      taxPercent: Number(visit.tax_percent ?? 0),
    },
  );

  const tests = store.queryAll<{ status: string }>(
    'SELECT status FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
    [visitId],
  );
  let status: 'pending' | 'partial' | 'completed' = 'pending';
  if (tests.length > 0 && tests.every((t) => t.status === 'completed')) {
    status = 'completed';
  } else if (tests.some((t) => t.status === 'completed')) {
    status = 'partial';
  }

  store.run(
    'UPDATE visits SET subtotal = ?, tax_amount = ?, total = ?, paid_amount = ?, status = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
    [totals.subtotal, totals.taxAmount, totals.total, totals.paidAmount, status, new Date().toISOString(), visitId],
  );
}

export function createVisitTestFromGroup(
  store: SqliteStore,
  visitId: string,
  billingItemId: string,
  grp: TestGroup,
  price: number,
  ageDays: number,
  gender: Gender,
  now: string,
): void {
  const visitTestId = randomUUID();
  const maxOrderRow = store.queryOne<{ max_order: number | null }>(
    'SELECT MAX(COALESCE(sort_order, 0)) as max_order FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
    [visitId],
  );
  const nextSortOrder = Number(maxOrderRow?.max_order ?? 0) + 1;
  store.run(
    `INSERT INTO visit_tests (
      id, visit_id, group_id, billing_item_id, group_code, group_name, name_on_report, report_type, plain_text_content,
      start_on_new_page, sort_order, category, sample_type, default_method, mrp,
      status, approved, sample_collected, remarks, created_at, updated_at, sync_dirty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 'pending', 0, 0, ?, ?, ?, 1)`,
    [
      visitTestId,
      visitId,
      grp.id,
      billingItemId,
      grp.code,
      grp.name,
      grp.nameOnReport ?? '',
      grp.reportType ?? 'PARAMETERS',
      grp.defaultPlainText ?? '',
      nextSortOrder,
      grp.category,
      grp.sampleType,
      grp.defaultMethod ?? '',
      price,
      grp.defaultRemarks ?? '',
      now,
      now,
    ],
  );

  for (const param of grp.parameters) {
    const resolved = resolveReferenceRange(param.ranges, ageDays, gender);
    store.run(
      `INSERT INTO test_results (
        id, visit_test_id, parameter_id, parameter_code, parameter_name, section_heading, unit,
        input_type, options_json, formula, formula_decimals, is_section_label, interpretation_html,
        value, flag, ref_display, ref_low, ref_high, note,
        sort_order, created_at, updated_at, sync_dirty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'normal', ?, ?, ?, '', ?, ?, ?, 1)`,
      [
        randomUUID(),
        visitTestId,
        param.id,
        param.code,
        param.name,
        param.sectionHeading,
        param.unit,
        param.inputType,
        JSON.stringify(param.options ?? []),
        param.formula,
        param.formulaDecimals ?? null,
        param.isSectionLabel ? 1 : 0,
        param.interpretationHtml ?? '',
        resolved.text,
        resolved.low ?? null,
        resolved.high ?? null,
        param.sortOrder,
        now,
        now,
      ],
    );
  }
}

export function mapRangeRows(rows: Record<string, unknown>[]): ParameterReferenceRange[] {
  return rows.map((rr) => ({
    id: String(rr.id),
    parameterId: String(rr.parameter_id),
    gender: String(rr.gender ?? 'Any') as ParameterReferenceRange['gender'],
    ageMinDays: Number(rr.age_min_days ?? 0),
    ageMaxDays: Number(rr.age_max_days ?? 45000),
    low: rr.low === null || rr.low === undefined ? null : Number(rr.low),
    high: rr.high === null || rr.high === undefined ? null : Number(rr.high),
    displayText: String(rr.display_text ?? ''),
  }));
}

export function ageDemographicsDays(age: number, ageUnit: RegisterVisitInput['patient']['ageUnit']): number {
  return ageToDays(age, ageUnit);
}
