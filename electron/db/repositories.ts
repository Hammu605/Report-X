import { randomUUID } from 'node:crypto';
import type { SqlValue } from 'sql.js';
import {
  ageToDays,
  calculateVisitTotals,
  evaluateDerivedParameters,
  evaluateResultFlag,
  resolveReferenceRange,
} from '../../src/shared/calculations';
import type {
  AnalyticsSummary,
  DashboardStats,
  Gender,
  GlobalSearchResult,
  LabSettings,
  ParameterReferenceRange,
  Patient,
  Payment,
  PaymentInput,
  PrintLayoutMode,
  Referer,
  RefererCommissionRow,
  RegisterVisitInput,
  TestGroup,
  TestPackage,
  TestParameter,
  TestResultEntry,
  VisitBillingItem,
  VisitDetail,
  VisitListRow,
  VisitTestDetail,
} from '../../src/shared/types';
import { SqliteStore } from './sqliteStore';

export interface SaveVisitResultInput {
  visitTestId: string;
  remarks?: string;
  status?: 'pending' | 'completed';
  results: Array<{
    resultId: string;
    value: string;
    note?: string;
  }>;
}

export interface UpsertTestGroupInput {
  id?: string;
  code: string;
  name: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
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
  phone: string;
  clinic: string;
  commissionPercent: number;
  notes: string;
}

export interface JsonBackupBundle {
  version: 1;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

const BACKUP_TABLES = [
  'settings',
  'referers',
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
] as const;

function toLocalIso(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function toLocalDateStr(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export class LabRepository {
  constructor(private readonly store: SqliteStore) {}

  getSettings(): LabSettings {
    const row = this.store.queryOne<Record<string, unknown>>('SELECT * FROM settings LIMIT 1');
    if (!row) {
      throw new Error('Lab settings row missing.');
    }
    return {
      id: String(row.id),
      labName: String(row.lab_name ?? ''),
      tagline: String(row.tagline ?? ''),
      address: String(row.address ?? ''),
      phones: String(row.phones ?? ''),
      email: String(row.email ?? ''),
      website: String(row.website ?? ''),
      logoDataUrl: String(row.logo_data_url ?? ''),
      watermarkDataUrl: String(row.watermark_data_url ?? ''),
      watermarkEnabled: Number(row.watermark_enabled ?? 1) === 1,
      doctorName: String(row.doctor_name ?? ''),
      doctorQualification: String(row.doctor_qualification ?? ''),
      signatureDataUrl: String(row.signature_data_url ?? ''),
      showSignatureDefault: Number(row.show_signature_default ?? 1) === 1,
      letterheadDefault: Number(row.letterhead_default ?? 1) === 1,
      letterheadTopMarginMm: Number(row.letterhead_top_margin_mm ?? 36),
      letterheadBottomMarginMm: Number(row.letterhead_bottom_margin_mm ?? 22),
      receiptFormatDefault: (String(row.receipt_format_default ?? 'a5') as LabSettings['receiptFormatDefault']),
      barcodeWidthMm: Number(row.barcode_width_mm ?? 50),
      barcodeHeightMm: Number(row.barcode_height_mm ?? 25),
      uidPrefix: String(row.uid_prefix ?? ''),
      nextUid: Number(row.next_uid ?? 45001),
      invoicePrefix: String(row.invoice_prefix ?? 'INV-'),
      nextInvoiceNo: Number(row.next_invoice_no ?? 1001),
      updatedAt: String(row.updated_at ?? ''),
    };
  }

  updateSettings(patch: Partial<LabSettings>): LabSettings {
    const current = this.getSettings();
    const merged: LabSettings = { ...current, ...patch, updatedAt: new Date().toISOString() };
    this.store.run(
      `UPDATE settings SET
        lab_name = ?, tagline = ?, address = ?, phones = ?, email = ?, website = ?,
        logo_data_url = ?, watermark_data_url = ?, watermark_enabled = ?,
        doctor_name = ?, doctor_qualification = ?, signature_data_url = ?,
        show_signature_default = ?, letterhead_default = ?,
        letterhead_top_margin_mm = ?, letterhead_bottom_margin_mm = ?,
        receipt_format_default = ?, barcode_width_mm = ?, barcode_height_mm = ?,
        uid_prefix = ?, next_uid = ?, invoice_prefix = ?, next_invoice_no = ?,
        updated_at = ?, sync_dirty = 1
      WHERE id = ?`,
      [
        merged.labName,
        merged.tagline,
        merged.address,
        merged.phones,
        merged.email,
        merged.website,
        merged.logoDataUrl,
        merged.watermarkDataUrl,
        merged.watermarkEnabled ? 1 : 0,
        merged.doctorName,
        merged.doctorQualification,
        merged.signatureDataUrl,
        merged.showSignatureDefault ? 1 : 0,
        merged.letterheadDefault ? 1 : 0,
        merged.letterheadTopMarginMm,
        merged.letterheadBottomMarginMm,
        merged.receiptFormatDefault,
        merged.barcodeWidthMm,
        merged.barcodeHeightMm,
        merged.uidPrefix,
        merged.nextUid,
        merged.invoicePrefix,
        merged.nextInvoiceNo,
        merged.updatedAt,
        merged.id,
      ],
    );
    this.store.persist();
    return this.getSettings();
  }

  findReturningByMobileOrQuery(query: string): Patient[] {
    const q = query.trim();
    if (!q) return [];
    const like = `%${q}%`;
    const rows = this.store.queryAll<Record<string, unknown>>(
      `SELECT * FROM patients
       WHERE deleted_at IS NULL AND (mobile LIKE ? OR uid LIKE ? OR full_name LIKE ?)
       ORDER BY updated_at DESC LIMIT 25`,
      [like, like, like],
    );
    return rows.map((r) => this.mapPatientRow(r));
  }

  searchPatients(query: string): GlobalSearchResult[] {
    const q = query.trim();
    const like = `%${q}%`;
    const sql = q
      ? `SELECT v.id as visit_id, v.patient_id, v.snap_uid, v.invoice_no, v.snap_title, v.snap_full_name,
                v.snap_mobile, v.visit_date
         FROM visits v
         WHERE v.deleted_at IS NULL AND (
           v.snap_full_name LIKE ? OR v.snap_uid LIKE ? OR v.invoice_no LIKE ? OR v.snap_mobile LIKE ?
           OR EXISTS (SELECT 1 FROM visit_tests vt WHERE vt.visit_id = v.id AND vt.deleted_at IS NULL AND (vt.group_name LIKE ? OR vt.group_code LIKE ?))
         )
         ORDER BY v.visit_date DESC LIMIT 20`
      : `SELECT v.id as visit_id, v.patient_id, v.snap_uid, v.invoice_no, v.snap_title, v.snap_full_name,
                v.snap_mobile, v.visit_date
         FROM visits v WHERE v.deleted_at IS NULL ORDER BY v.visit_date DESC LIMIT 12`;
    const params: SqlValue[] = q ? [like, like, like, like, like, like] : [];
    const rows = this.store.queryAll<Record<string, unknown>>(sql, params);
    return rows.map((r) => {
      const vtRows = this.store.queryAll<{ group_name: string }>(
        'SELECT group_name FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
        [String(r.visit_id)],
      );
      return {
        visitId: String(r.visit_id),
        patientId: String(r.patient_id),
        uid: String(r.snap_uid),
        invoiceNo: String(r.invoice_no),
        fullName: `${r.snap_title ? `${r.snap_title} ` : ''}${r.snap_full_name}`.trim(),
        mobile: String(r.snap_mobile ?? ''),
        testSummary: vtRows.map((t) => t.group_name).join(', '),
        visitDate: String(r.visit_date),
      };
    });
  }

  listPatients(filters?: { query?: string; fromDate?: string; toDate?: string; status?: string }): VisitListRow[] {
    const clauses = ['v.deleted_at IS NULL'];
    const params: SqlValue[] = [];
    if (filters?.query?.trim()) {
      const like = `%${filters.query.trim()}%`;
      clauses.push('(v.snap_full_name LIKE ? OR v.snap_uid LIKE ? OR v.snap_mobile LIKE ? OR v.invoice_no LIKE ?)');
      params.push(like, like, like, like);
    }
    if (filters?.fromDate) {
      clauses.push('substr(v.visit_date, 1, 10) >= ?');
      params.push(filters.fromDate);
    }
    if (filters?.toDate) {
      clauses.push('substr(v.visit_date, 1, 10) <= ?');
      params.push(filters.toDate);
    }
    if (filters?.status && filters.status !== 'all') {
      clauses.push('v.status = ?');
      params.push(filters.status);
    }

    const visits = this.store.queryAll<Record<string, unknown>>(
      `SELECT * FROM visits v WHERE ${clauses.join(' AND ')} ORDER BY v.visit_date DESC, v.created_at DESC LIMIT 300`,
      params,
    );

    return visits.map((v) => {
      const tests = this.store.queryAll<Record<string, unknown>>(
        'SELECT id, group_code, group_name, status, sample_collected FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
        [String(v.id)],
      );
      const total = Number(v.total ?? 0);
      const paid = Number(v.paid_amount ?? 0);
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
        balance: Math.max(0, Math.round((total - paid) * 100) / 100),
        status: String(v.status ?? 'pending') as VisitListRow['status'],
        tests: tests.map((t) => ({
          id: String(t.id),
          code: String(t.group_code),
          name: String(t.group_name),
          status: String(t.status) as 'pending' | 'completed',
          sampleCollected: Number(t.sample_collected ?? 0) === 1,
        })),
      };
    });
  }

  registerVisit(input: RegisterVisitInput): VisitDetail {
    return this.store.transaction(() => {
      const now = toLocalIso();
      const visitDate = input.visitDate || now;
      const settings = this.getSettings();

      let patientId = input.existingPatientId;
      let uid = '';

      if (patientId) {
        const existing = this.store.queryOne<Record<string, unknown>>(
          'SELECT * FROM patients WHERE id = ? AND deleted_at IS NULL',
          [patientId],
        );
        if (!existing) {
          throw new Error('Selected returning patient not found.');
        }
        uid = String(existing.uid);
        this.store.run(
          `UPDATE patients SET title = ?, full_name = ?, age = ?, age_unit = ?, gender = ?,
           mobile = ?, email = ?, address = ?, care_of = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?`,
          [
            input.patient.title,
            input.patient.fullName.trim(),
            input.patient.age,
            input.patient.ageUnit,
            input.patient.gender,
            input.patient.mobile.trim(),
            input.patient.email ?? '',
            input.patient.address ?? '',
            input.patient.careOf ?? '',
            now,
            patientId,
          ],
        );
      } else {
        patientId = randomUUID();
        uid = `${settings.uidPrefix}${settings.nextUid}`;
        this.store.run(
          `INSERT INTO patients (
            id, uid, title, full_name, age, age_unit, gender, mobile, email, address, care_of,
            created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            patientId,
            uid,
            input.patient.title,
            input.patient.fullName.trim(),
            input.patient.age,
            input.patient.ageUnit,
            input.patient.gender,
            input.patient.mobile.trim(),
            input.patient.email ?? '',
            input.patient.address ?? '',
            input.patient.careOf ?? '',
            now,
            now,
          ],
        );
        this.store.run('UPDATE settings SET next_uid = next_uid + 1, updated_at = ? WHERE id = ?', [now, settings.id]);
      }

      const invoiceNo = `${settings.invoicePrefix}${settings.nextInvoiceNo}`;
      this.store.run('UPDATE settings SET next_invoice_no = next_invoice_no + 1, updated_at = ? WHERE id = ?', [
        now,
        settings.id,
      ]);

      let refererName = 'SELF';
      if (input.refererId) {
        const ref = this.store.queryOne<{ name: string }>('SELECT name FROM referers WHERE id = ? AND deleted_at IS NULL', [
          input.refererId,
        ]);
        if (ref) refererName = ref.name;
      }

      const visitId = randomUUID();
      this.store.run(
        `INSERT INTO visits (
          id, patient_id, invoice_no, snap_uid, snap_title, snap_full_name, snap_age, snap_age_unit,
          snap_gender, snap_mobile, snap_email, snap_address, snap_care_of, referer_id, referer_name,
          doctor_name, partner_price_applied, subtotal, discount, total, paid_amount, visit_date,
          print_mode, status, created_at, updated_at, sync_dirty
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, ?, 'separate', 'pending', ?, ?, 1)`,
        [
          visitId,
          patientId,
          invoiceNo,
          uid,
          input.patient.title,
          input.patient.fullName.trim(),
          input.patient.age,
          input.patient.ageUnit,
          input.patient.gender,
          input.patient.mobile.trim(),
          input.patient.email ?? '',
          input.patient.address ?? '',
          input.patient.careOf ?? '',
          input.refererId ?? null,
          refererName,
          input.doctorName ?? (refererName !== 'SELF' ? refererName : ''),
          input.partnerPriceApplied ? 1 : 0,
          Math.max(0, input.visitDiscount || 0),
          visitDate,
          now,
          now,
        ],
      );

      for (const item of input.items) {
        this.insertBillingItemAndExpandTests(visitId, item, input.partnerPriceApplied, {
          age: input.patient.age,
          ageUnit: input.patient.ageUnit,
          gender: input.patient.gender,
        });
      }

      for (const pay of input.payments) {
        if ((pay.amount ?? 0) > 0) {
          this.store.run(
            `INSERT INTO payments (id, visit_id, amount, mode, is_refund, paid_at, note, created_at, updated_at, sync_dirty)
             VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 1)`,
            [randomUUID(), visitId, pay.amount, pay.mode, visitDate, pay.note ?? '', now, now],
          );
        }
      }

      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  addBillingItemToVisit(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number },
  ): VisitDetail {
    return this.store.transaction(() => {
      const visit = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM visits WHERE id = ? AND deleted_at IS NULL',
        [visitId],
      );
      if (!visit) throw new Error('Visit not found.');
      this.insertBillingItemAndExpandTests(
        visitId,
        item,
        Number(visit.partner_price_applied ?? 0) === 1,
        {
          age: Number(visit.snap_age ?? 0),
          ageUnit: String(visit.snap_age_unit ?? 'Years') as RegisterVisitInput['patient']['ageUnit'],
          gender: String(visit.snap_gender ?? 'Male') as Gender,
        },
      );
      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  removeBillingItemFromVisit(visitId: string, billingItemId: string): VisitDetail {
    return this.store.transaction(() => {
      const now = new Date().toISOString();
      this.store.run(
        'UPDATE visit_billing_items SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ? AND visit_id = ?',
        [now, now, billingItemId, visitId],
      );
      const tests = this.store.queryAll<{ id: string }>(
        'SELECT id FROM visit_tests WHERE billing_item_id = ? AND visit_id = ? AND deleted_at IS NULL',
        [billingItemId, visitId],
      );
      for (const t of tests) {
        this.store.run(
          'UPDATE test_results SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_test_id = ?',
          [now, now, t.id],
        );
      }
      this.store.run(
        'UPDATE visit_tests SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE billing_item_id = ? AND visit_id = ?',
        [now, now, billingItemId, visitId],
      );
      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  updateVisitDiscount(visitId: string, visitDiscount: number): VisitDetail {
    return this.store.transaction(() => {
      this.store.run('UPDATE visits SET discount = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
        Math.max(0, visitDiscount),
        new Date().toISOString(),
        visitId,
      ]);
      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  updateVisitPrintMode(visitId: string, printMode: PrintLayoutMode): VisitDetail {
    this.store.run('UPDATE visits SET print_mode = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
      printMode,
      new Date().toISOString(),
      visitId,
    ]);
    this.store.persist();
    return this.getPatientDetail(visitId);
  }

  recordPayment(visitId: string, payment: PaymentInput): VisitDetail {
    return this.store.transaction(() => {
      const visit = this.store.queryOne<{ paid_amount: number }>(
        'SELECT paid_amount FROM visits WHERE id = ? AND deleted_at IS NULL',
        [visitId],
      );
      if (!visit) throw new Error('Visit not found.');
      const amt = Math.max(0, Number(payment.amount) || 0);
      if (amt <= 0) throw new Error('Amount must be greater than 0.');
      if (payment.isRefund && amt > Number(visit.paid_amount ?? 0)) {
        throw new Error(`Refund amount (${amt}) cannot exceed paid amount (${visit.paid_amount}).`);
      }

      const now = toLocalIso();
      this.store.run(
        `INSERT INTO payments (id, visit_id, amount, mode, is_refund, paid_at, note, created_at, updated_at, sync_dirty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          randomUUID(),
          visitId,
          amt,
          payment.mode ?? 'Cash',
          payment.isRefund ? 1 : 0,
          now,
          payment.note ?? '',
          now,
          now,
        ],
      );
      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  getPatientDetail(visitId: string): VisitDetail {
    const v = this.store.queryOne<Record<string, unknown>>(
      'SELECT * FROM visits WHERE id = ? AND deleted_at IS NULL',
      [visitId],
    );
    if (!v) throw new Error(`Visit ${visitId} not found.`);

    const billingRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM visit_billing_items WHERE visit_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
      [visitId],
    );
    const billingItems: VisitBillingItem[] = billingRows.map((b) => ({
      id: String(b.id),
      visitId: String(b.visit_id),
      itemType: String(b.item_type) as 'group' | 'package',
      refId: String(b.ref_id),
      code: String(b.code),
      name: String(b.name),
      unitPrice: Number(b.unit_price ?? 0),
      itemDiscount: Number(b.item_discount ?? 0),
      netAmount: Number(b.net_amount ?? 0),
    }));

    const vtRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
      [visitId],
    );
    const visitTests: VisitTestDetail[] = vtRows.map((vt) => {
      const resRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM test_results WHERE visit_test_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
        [String(vt.id)],
      );
      return {
        id: String(vt.id),
        visitId: String(vt.visit_id),
        groupId: String(vt.group_id),
        billingItemId: String(vt.billing_item_id),
        groupCode: String(vt.group_code),
        groupName: String(vt.group_name),
        category: String(vt.category ?? ''),
        sampleType: String(vt.sample_type ?? ''),
        mrp: Number(vt.mrp ?? 0),
        status: String(vt.status ?? 'pending') as 'pending' | 'completed',
        sampleCollected: Number(vt.sample_collected ?? 0) === 1,
        sampleCollectedAt: vt.sample_collected_at ? String(vt.sample_collected_at) : null,
        completedAt: vt.completed_at ? String(vt.completed_at) : null,
        remarks: String(vt.remarks ?? ''),
        results: resRows.map((r) => this.mapResultRow(r)),
      };
    });

    const payRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM payments WHERE visit_id = ? AND deleted_at IS NULL ORDER BY paid_at ASC',
      [visitId],
    );
    const payments: Payment[] = payRows.map((p) => ({
      id: String(p.id),
      visitId: String(p.visit_id),
      amount: Number(p.amount ?? 0),
      mode: String(p.mode ?? 'Cash') as Payment['mode'],
      isRefund: Number(p.is_refund ?? 0) === 1,
      paidAt: String(p.paid_at),
      note: String(p.note ?? ''),
    }));

    const prevRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT id, invoice_no, visit_date, total, status FROM visits WHERE patient_id = ? AND id != ? AND deleted_at IS NULL ORDER BY visit_date DESC LIMIT 10',
      [String(v.patient_id), visitId],
    );
    const previousVisits = prevRows.map((pv) => {
      const names = this.store
        .queryAll<{ group_name: string }>(
          'SELECT group_name FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
          [String(pv.id)],
        )
        .map((x) => x.group_name);
      return {
        id: String(pv.id),
        invoiceNo: String(pv.invoice_no),
        visitDate: String(pv.visit_date),
        total: Number(pv.total ?? 0),
        testNames: names,
        status: String(pv.status ?? 'pending'),
      };
    });

    const total = Number(v.total ?? 0);
    const paidAmount = Number(v.paid_amount ?? 0);

    return {
      id: String(v.id),
      patientId: String(v.patient_id),
      invoiceNo: String(v.invoice_no),
      patientSnapshot: {
        uid: String(v.snap_uid),
        title: String(v.snap_title ?? ''),
        fullName: String(v.snap_full_name),
        age: Number(v.snap_age ?? 0),
        ageUnit: String(v.snap_age_unit ?? 'Years') as VisitDetail['patientSnapshot']['ageUnit'],
        gender: String(v.snap_gender ?? 'Male') as Gender,
        mobile: String(v.snap_mobile ?? ''),
        email: String(v.snap_email ?? ''),
        address: String(v.snap_address ?? ''),
        careOf: String(v.snap_care_of ?? ''),
      },
      refererId: v.referer_id ? String(v.referer_id) : null,
      refererName: String(v.referer_name ?? 'SELF'),
      doctorName: String(v.doctor_name ?? ''),
      partnerPriceApplied: Number(v.partner_price_applied ?? 0) === 1,
      subtotal: Number(v.subtotal ?? 0),
      discount: Number(v.discount ?? 0),
      total,
      paidAmount,
      balance: Math.max(0, Math.round((total - paidAmount) * 100) / 100),
      visitDate: String(v.visit_date),
      printMode: String(v.print_mode ?? 'separate') as PrintLayoutMode,
      status: String(v.status ?? 'pending') as VisitDetail['status'],
      billingItems,
      visitTests,
      payments,
      previousVisits,
      createdAt: String(v.created_at),
      updatedAt: String(v.updated_at),
    };
  }

  listSampleQueue(filter?: 'pending' | 'collected' | 'all') {
    const clauses = ['vt.deleted_at IS NULL', 'v.deleted_at IS NULL'];
    if (filter === 'pending') clauses.push('vt.sample_collected = 0');
    if (filter === 'collected') clauses.push('vt.sample_collected = 1');

    return this.store.queryAll<Record<string, unknown>>(
      `SELECT vt.id as visitTestId, vt.visit_id as visitId, vt.group_code as groupCode, vt.group_name as groupName,
              vt.sample_type as sampleType, vt.sample_collected as sampleCollected, vt.sample_collected_at as sampleCollectedAt,
              v.snap_uid as uid, v.snap_title as title, v.snap_full_name as fullName,
              v.snap_age as age, v.snap_age_unit as ageUnit, v.snap_gender as gender, v.invoice_no as invoiceNo, v.visit_date as visitDate
       FROM visit_tests vt
       JOIN visits v ON v.id = vt.visit_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY vt.sample_collected ASC, v.visit_date DESC LIMIT 300`,
    ).map((r) => ({
      visitTestId: String(r.visitTestId),
      visitId: String(r.visitId),
      groupCode: String(r.groupCode),
      groupName: String(r.groupName),
      sampleType: String(r.sampleType ?? ''),
      sampleCollected: Number(r.sampleCollected ?? 0) === 1,
      sampleCollectedAt: r.sampleCollectedAt ? String(r.sampleCollectedAt) : null,
      uid: String(r.uid),
      patientName: `${r.title ? `${r.title} ` : ''}${r.fullName}`.trim(),
      ageGender: `${r.age} ${r.ageUnit} / ${r.gender}`,
      invoiceNo: String(r.invoiceNo),
      visitDate: String(r.visitDate),
    }));
  }

  markSamplesCollected(visitTestIds: string[], collectedAt?: string): void {
    const ts = collectedAt || new Date().toISOString();
    this.store.transaction(() => {
      for (const id of visitTestIds) {
        this.store.run(
          'UPDATE visit_tests SET sample_collected = 1, sample_collected_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
          [ts, ts, id],
        );
      }
    });
  }

  listReportsQueue(filter?: 'pending' | 'completed' | 'all') {
    const clauses = ['v.deleted_at IS NULL'];
    if (filter === 'pending') clauses.push("v.status != 'completed'");
    if (filter === 'completed') clauses.push("v.status = 'completed'");
    const visits = this.store.queryAll<Record<string, unknown>>(
      `SELECT * FROM visits v WHERE ${clauses.join(' AND ')} ORDER BY v.visit_date DESC, v.created_at DESC LIMIT 300`,
    );
    return visits.map((v) => {
      const tests = this.store.queryAll<Record<string, unknown>>(
        'SELECT id, group_code, group_name, status, sample_collected FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY created_at ASC',
        [String(v.id)],
      );
      const total = Number(v.total ?? 0);
      const paid = Number(v.paid_amount ?? 0);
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
        balance: Math.max(0, Math.round((total - paid) * 100) / 100),
        status: String(v.status ?? 'pending') as VisitListRow['status'],
        tests: tests.map((t) => ({
          id: String(t.id),
          code: String(t.group_code),
          name: String(t.group_name),
          status: String(t.status) as 'pending' | 'completed',
          sampleCollected: Number(t.sample_collected ?? 0) === 1,
        })),
      };
    });
  }

  saveVisitResults(visitId: string, updates: SaveVisitResultInput[], markAllComplete: boolean): VisitDetail {
    return this.store.transaction(() => {
      const now = new Date().toISOString();
      for (const upd of updates) {
        const vt = this.store.queryOne<Record<string, unknown>>(
          'SELECT * FROM visit_tests WHERE id = ? AND visit_id = ? AND deleted_at IS NULL',
          [upd.visitTestId, visitId],
        );
        if (!vt) continue;

        const existingResults = this.store.queryAll<Record<string, unknown>>(
          'SELECT * FROM test_results WHERE visit_test_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
          [upd.visitTestId],
        );

        const valueById = new Map<string, { value: string; note: string }>();
        for (const r of existingResults) {
          valueById.set(String(r.id), { value: String(r.value ?? ''), note: String(r.note ?? '') });
        }
        for (const entry of upd.results) {
          const prev = valueById.get(entry.resultId);
          valueById.set(entry.resultId, {
            value: entry.value,
            note: entry.note ?? prev?.note ?? '',
          });
        }

        const valuesByCode: Record<string, string> = {};
        const paramsForDerived: Array<{ id: string; code: string; formula: string }> = [];
        for (const r of existingResults) {
          const code = String(r.parameter_code);
          const v = valueById.get(String(r.id))?.value ?? '';
          valuesByCode[code] = v;
          paramsForDerived.push({ id: String(r.id), code, formula: String(r.formula ?? '') });
        }
        const derivedMap = evaluateDerivedParameters(paramsForDerived, valuesByCode);

        let allFilled = existingResults.length > 0;
        for (const r of existingResults) {
          const id = String(r.id);
          const code = String(r.parameter_code);
          const formula = String(r.formula ?? '');
          const manual = valueById.get(id);
          const finalValue = formula.trim() ? (derivedMap[code] ?? '') : (manual?.value ?? '');
          if (!finalValue.trim()) allFilled = false;

          const flag = evaluateResultFlag(finalValue, {
            low: r.ref_low === null || r.ref_low === undefined ? undefined : Number(r.ref_low),
            high: r.ref_high === null || r.ref_high === undefined ? undefined : Number(r.ref_high),
          });
          this.store.run(
            'UPDATE test_results SET value = ?, flag = ?, note = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
            [finalValue, flag, manual?.note ?? '', now, id],
          );
        }

        const nextStatus = markAllComplete || upd.status === 'completed' || allFilled ? 'completed' : 'pending';
        this.store.run(
          'UPDATE visit_tests SET status = ?, remarks = ?, completed_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
          [
            nextStatus,
            upd.remarks ?? String(vt.remarks ?? ''),
            nextStatus === 'completed' ? now : null,
            now,
            upd.visitTestId,
          ],
        );
      }

      if (markAllComplete) {
        this.store.run(
          "UPDATE visit_tests SET status = 'completed', completed_at = COALESCE(completed_at, ?), updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL",
          [now, now, visitId],
        );
      }

      this.recalculateVisit(visitId);
      return this.getPatientDetail(visitId);
    });
  }

  listTestGroups(): TestGroup[] {
    const groups = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM test_groups WHERE deleted_at IS NULL ORDER BY name ASC',
    );
    return groups.map((g) => {
      const paramRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM test_parameters WHERE group_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
        [String(g.id)],
      );
      const parameters: TestParameter[] = paramRows.map((p) => {
        const rangeRows = this.store.queryAll<Record<string, unknown>>(
          'SELECT * FROM parameter_reference_ranges WHERE parameter_id = ? AND deleted_at IS NULL ORDER BY age_min_days ASC',
          [String(p.id)],
        );
        const ranges: ParameterReferenceRange[] = rangeRows.map((r) => ({
          id: String(r.id),
          parameterId: String(r.parameter_id),
          gender: String(r.gender ?? 'Any') as ParameterReferenceRange['gender'],
          ageMinDays: Number(r.age_min_days ?? 0),
          ageMaxDays: Number(r.age_max_days ?? 45000),
          low: r.low === null || r.low === undefined ? null : Number(r.low),
          high: r.high === null || r.high === undefined ? null : Number(r.high),
          displayText: String(r.display_text ?? ''),
        }));
        return {
          id: String(p.id),
          groupId: String(p.group_id),
          code: String(p.code),
          sectionHeading: String(p.section_heading ?? ''),
          name: String(p.name),
          unit: String(p.unit ?? ''),
          inputType: String(p.input_type ?? 'numeric') as TestParameter['inputType'],
          options: JSON.parse(String(p.options_json ?? '[]')),
          formula: String(p.formula ?? ''),
          method: String(p.method ?? ''),
          sortOrder: Number(p.sort_order ?? 0),
          ranges,
        };
      });
      return {
        id: String(g.id),
        code: String(g.code),
        name: String(g.name),
        category: String(g.category ?? ''),
        mrp: Number(g.mrp ?? 0),
        partnerPrice: Number(g.partner_price ?? 0),
        sampleType: String(g.sample_type ?? ''),
        defaultMethod: String(g.default_method ?? ''),
        active: Number(g.active ?? 1) === 1,
        parameters,
        createdAt: String(g.created_at),
        updatedAt: String(g.updated_at),
      };
    });
  }

  upsertTestGroup(input: UpsertTestGroupInput): TestGroup {
    const groupId = input.id || randomUUID();
    this.store.transaction(() => {
      const now = new Date().toISOString();
      const existing = this.store.queryOne<{ id: string }>('SELECT id FROM test_groups WHERE id = ?', [groupId]);
      if (existing) {
        this.store.run(
          `UPDATE test_groups SET code = ?, name = ?, category = ?, mrp = ?, partner_price = ?,
           sample_type = ?, default_method = ?, active = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
          [
            input.code.trim(),
            input.name.trim(),
            input.category.trim(),
            input.mrp,
            input.partnerPrice,
            input.sampleType.trim(),
            input.defaultMethod.trim(),
            input.active === false ? 0 : 1,
            now,
            groupId,
          ],
        );
        const oldParams = this.store.queryAll<{ id: string }>('SELECT id FROM test_parameters WHERE group_id = ?', [groupId]);
        for (const op of oldParams) {
          this.store.run('UPDATE parameter_reference_ranges SET deleted_at = ?, updated_at = ? WHERE parameter_id = ?', [
            now,
            now,
            op.id,
          ]);
        }
        this.store.run('UPDATE test_parameters SET deleted_at = ?, updated_at = ? WHERE group_id = ?', [now, now, groupId]);
      } else {
        this.store.run(
          `INSERT INTO test_groups (
            id, code, name, category, mrp, partner_price, sample_type, default_method, active, created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            groupId,
            input.code.trim(),
            input.name.trim(),
            input.category.trim(),
            input.mrp,
            input.partnerPrice,
            input.sampleType.trim(),
            input.defaultMethod.trim(),
            input.active === false ? 0 : 1,
            now,
            now,
          ],
        );
      }

      input.parameters.forEach((p, idx) => {
        const paramId = p.id || randomUUID();
        const existingParam = this.store.queryOne<{ id: string }>('SELECT id FROM test_parameters WHERE id = ?', [paramId]);
        if (existingParam) {
          this.store.run(
            `UPDATE test_parameters SET code = ?, section_heading = ?, name = ?, unit = ?, input_type = ?,
             options_json = ?, formula = ?, method = ?, sort_order = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
            [
              p.code.trim(),
              p.sectionHeading.trim(),
              p.name.trim(),
              p.unit.trim(),
              p.inputType,
              JSON.stringify(p.options ?? []),
              p.formula.trim(),
              p.method.trim(),
              p.sortOrder ?? idx + 1,
              now,
              paramId,
            ],
          );
        } else {
          this.store.run(
            `INSERT INTO test_parameters (
              id, group_id, code, section_heading, name, unit, input_type, options_json,
              formula, method, sort_order, created_at, updated_at, sync_dirty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              paramId,
              groupId,
              p.code.trim(),
              p.sectionHeading.trim(),
              p.name.trim(),
              p.unit.trim(),
              p.inputType,
              JSON.stringify(p.options ?? []),
              p.formula.trim(),
              p.method.trim(),
              p.sortOrder ?? idx + 1,
              now,
              now,
            ],
          );
        }

        for (const r of p.ranges) {
          const rid = r.id || randomUUID();
          const existingRng = this.store.queryOne<{ id: string }>(
            'SELECT id FROM parameter_reference_ranges WHERE id = ?',
            [rid],
          );
          if (existingRng) {
            this.store.run(
              `UPDATE parameter_reference_ranges SET gender = ?, age_min_days = ?, age_max_days = ?,
               low = ?, high = ?, display_text = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
              [r.gender, r.ageMinDays, r.ageMaxDays, r.low ?? null, r.high ?? null, r.displayText, now, rid],
            );
          } else {
            this.store.run(
              `INSERT INTO parameter_reference_ranges (
                id, parameter_id, gender, age_min_days, age_max_days, low, high, display_text, created_at, updated_at, sync_dirty
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
              [rid, paramId, r.gender, r.ageMinDays, r.ageMaxDays, r.low ?? null, r.high ?? null, r.displayText, now, now],
            );
          }
        }
      });
    });

    return this.listTestGroups().find((g) => g.id === groupId)!;
  }

  deleteTestGroup(id: string): void {
    const now = new Date().toISOString();
    this.store.run('UPDATE test_groups SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, now, id]);
    this.store.persist();
  }

  listPackages(): TestPackage[] {
    const pkgs = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM test_packages WHERE deleted_at IS NULL ORDER BY name ASC',
    );
    return pkgs.map((p) => {
      const items = this.store.queryAll<{ group_id: string }>(
        'SELECT group_id FROM package_items WHERE package_id = ? AND deleted_at IS NULL',
        [String(p.id)],
      );
      return {
        id: String(p.id),
        code: String(p.code),
        name: String(p.name),
        description: String(p.description ?? ''),
        mrp: Number(p.mrp ?? 0),
        partnerPrice: Number(p.partner_price ?? 0),
        groupIds: items.map((i) => i.group_id),
        active: Number(p.active ?? 1) === 1,
        createdAt: String(p.created_at),
        updatedAt: String(p.updated_at),
      };
    });
  }

  upsertPackage(input: UpsertPackageInput): TestPackage {
    const pkgId = input.id || randomUUID();
    this.store.transaction(() => {
      const now = new Date().toISOString();
      const existing = this.store.queryOne<{ id: string }>('SELECT id FROM test_packages WHERE id = ?', [pkgId]);
      if (existing) {
        this.store.run(
          `UPDATE test_packages SET code = ?, name = ?, description = ?, mrp = ?, partner_price = ?,
           active = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
          [
            input.code.trim(),
            input.name.trim(),
            input.description.trim(),
            input.mrp,
            input.partnerPrice,
            input.active === false ? 0 : 1,
            now,
            pkgId,
          ],
        );
        this.store.run('UPDATE package_items SET deleted_at = ?, updated_at = ? WHERE package_id = ?', [now, now, pkgId]);
      } else {
        this.store.run(
          `INSERT INTO test_packages (id, code, name, description, mrp, partner_price, active, created_at, updated_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [pkgId, input.code.trim(), input.name.trim(), input.description.trim(), input.mrp, input.partnerPrice, input.active === false ? 0 : 1, now, now],
        );
      }

      for (const gid of input.groupIds) {
        this.store.run(
          'INSERT INTO package_items (id, package_id, group_id, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, ?, 1)',
          [randomUUID(), pkgId, gid, now, now],
        );
      }
    });
    return this.listPackages().find((p) => p.id === pkgId)!;
  }

  deletePackage(id: string): void {
    const now = new Date().toISOString();
    this.store.run('UPDATE test_packages SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, now, id]);
    this.store.persist();
  }

  listReferers(): Referer[] {
    return this.store
      .queryAll<Record<string, unknown>>('SELECT * FROM referers WHERE deleted_at IS NULL ORDER BY name ASC')
      .map((r) => ({
        id: String(r.id),
        name: String(r.name),
        phone: String(r.phone ?? ''),
        clinic: String(r.clinic ?? ''),
        commissionPercent: Number(r.commission_percent ?? 0),
        notes: String(r.notes ?? ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
  }

  upsertReferer(input: UpsertRefererInput): Referer {
    const id = input.id || randomUUID();
    const now = new Date().toISOString();
    const existing = this.store.queryOne<{ id: string }>('SELECT id FROM referers WHERE id = ?', [id]);
    if (existing) {
      this.store.run(
        `UPDATE referers SET name = ?, phone = ?, clinic = ?, commission_percent = ?, notes = ?,
         updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
        [input.name.trim(), input.phone.trim(), input.clinic.trim(), input.commissionPercent, input.notes.trim(), now, id],
      );
    } else {
      this.store.run(
        `INSERT INTO referers (id, name, phone, clinic, commission_percent, notes, created_at, updated_at, sync_dirty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [id, input.name.trim(), input.phone.trim(), input.clinic.trim(), input.commissionPercent, input.notes.trim(), now, now],
      );
    }
    this.store.persist();
    return this.listReferers().find((r) => r.id === id)!;
  }

  deleteReferer(id: string): void {
    const now = new Date().toISOString();
    this.store.run('UPDATE referers SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, now, id]);
    this.store.persist();
  }

  getRefererCommissionReport(range: '7d' | '30d' | 'all'): RefererCommissionRow[] {
    const since = this.computeRangeCutoff(range);
    const referers = this.listReferers();
    return referers.map((ref) => {
      const visits = this.store.queryAll<Record<string, unknown>>(
        `SELECT total, partner_price_applied FROM visits
         WHERE deleted_at IS NULL AND referer_id = ? ${since ? 'AND substr(visit_date, 1, 10) >= ?' : ''}`,
        since ? [ref.id, since] : [ref.id],
      );
      let totalBilled = 0;
      let commissionableAmount = 0;
      for (const v of visits) {
        const amt = Number(v.total ?? 0);
        totalBilled += amt;
        if (Number(v.partner_price_applied ?? 0) === 0) {
          commissionableAmount += amt;
        }
      }
      const commissionEarned = Math.round(((commissionableAmount * ref.commissionPercent) / 100) * 100) / 100;
      return {
        refererId: ref.id,
        name: ref.name,
        clinic: ref.clinic,
        phone: ref.phone,
        commissionPercent: ref.commissionPercent,
        visitCount: visits.length,
        totalBilled: Math.round(totalBilled * 100) / 100,
        commissionableAmount: Math.round(commissionableAmount * 100) / 100,
        commissionEarned,
      };
    });
  }

  getDashboardStats(range: 'today' | '7d' | '30d'): DashboardStats {
    const todayStr = toLocalDateStr();
    const yesterday = toLocalDateStr(new Date(Date.now() - 86400000));
    const cutoff = range === 'today' ? todayStr : this.computeRangeCutoff(range)!;

    const visits = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM visits WHERE deleted_at IS NULL AND substr(visit_date, 1, 10) >= ?',
      [cutoff],
    );
    const yesterdayCount =
      this.store.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM visits WHERE deleted_at IS NULL AND substr(visit_date, 1, 10) = ?',
        [yesterday],
      )?.cnt ?? 0;

    let reportsCompleted = 0;
    let revenueTotal = 0;
    let revenueDue = 0;
    for (const v of visits) {
      if (v.status === 'completed') reportsCompleted++;
      const t = Number(v.total ?? 0);
      const p = Number(v.paid_amount ?? 0);
      revenueTotal += t;
      revenueDue += Math.max(0, t - p);
    }

    const allPending = this.store.queryAll<{ visit_date: string }>(
      "SELECT visit_date FROM visits WHERE deleted_at IS NULL AND status != 'completed' ORDER BY visit_date ASC",
    );
    const samplesNotCollected =
      this.store.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM visit_tests vt JOIN visits v ON v.id = vt.visit_id WHERE vt.deleted_at IS NULL AND v.deleted_at IS NULL AND vt.sample_collected = 0',
      )?.cnt ?? 0;
    const invoicesUnpaid =
      this.store.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM visits WHERE deleted_at IS NULL AND (total - paid_amount) > 0.01',
      )?.cnt ?? 0;

    // Trend buckets
    const trendMap = new Map<string, { registrations: number; completed: number }>();
    for (const v of visits) {
      const key =
        range === 'today'
          ? `${String(v.visit_date).slice(11, 13) || '09'}:00`
          : String(v.visit_date).slice(0, 10);
      const curr = trendMap.get(key) ?? { registrations: 0, completed: 0 };
      curr.registrations++;
      if (v.status === 'completed') curr.completed++;
      trendMap.set(key, curr);
    }
    const trends = Array.from(trendMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, val]) => ({ label, ...val }));

    const popularTestGroups = this.store
      .queryAll<{ code: string; name: string; cnt: number }>(
        `SELECT group_code as code, group_name as name, COUNT(*) as cnt
         FROM visit_tests WHERE deleted_at IS NULL
         GROUP BY group_code, group_name ORDER BY cnt DESC LIMIT 6`,
      )
      .map((r) => ({ code: r.code, name: r.name, count: Number(r.cnt) }));

    const referralSources = this.store
      .queryAll<{ name: string; cnt: number }>(
        `SELECT referer_name as name, COUNT(*) as cnt FROM visits
         WHERE deleted_at IS NULL GROUP BY referer_name ORDER BY cnt DESC LIMIT 6`,
      )
      .map((r) => ({ name: r.name || 'SELF', count: Number(r.cnt) }));

    const recentRows = this.store.queryAll<Record<string, unknown>>(
      `SELECT vt.group_name, vt.status, vt.updated_at, v.id as visit_id, v.snap_full_name
       FROM visit_tests vt JOIN visits v ON v.id = vt.visit_id
       WHERE vt.deleted_at IS NULL AND v.deleted_at IS NULL
       ORDER BY vt.updated_at DESC LIMIT 8`,
    );
    const recentActivity = recentRows.map((r, idx) => ({
      id: `${r.visit_id}-${idx}`,
      text: `${r.group_name} ${r.status === 'completed' ? 'report completed' : 'registered'} for ${r.snap_full_name}`,
      at: String(r.updated_at),
      visitId: String(r.visit_id),
    }));

    return {
      range,
      patientsCount: visits.length,
      patientsDelta: range === 'today' ? visits.length - yesterdayCount : 0,
      reportsCompleted,
      reportsDueToday: visits.length,
      pendingReports: allPending.length,
      oldestPendingDate: allPending.length > 0 ? allPending[0].visit_date : null,
      revenueTotal: Math.round(revenueTotal * 100) / 100,
      revenueDue: Math.round(revenueDue * 100) / 100,
      trends,
      workQueue: {
        pendingReports: allPending.length,
        samplesNotCollected,
        invoicesUnpaid,
      },
      popularTestGroups,
      referralSources,
      recentActivity,
    };
  }

  getAnalytics(range: '7d' | '30d' | 'all'): AnalyticsSummary {
    const cutoff = this.computeRangeCutoff(range);
    const visits = this.store.queryAll<Record<string, unknown>>(
      `SELECT * FROM visits WHERE deleted_at IS NULL ${cutoff ? 'AND substr(visit_date, 1, 10) >= ?' : ''}`,
      cutoff ? [cutoff] : [],
    );

    let totalRevenue = 0;
    let totalCollected = 0;
    const dailyMap = new Map<string, { revenue: number; visits: number }>();
    for (const v of visits) {
      const t = Number(v.total ?? 0);
      const p = Number(v.paid_amount ?? 0);
      totalRevenue += t;
      totalCollected += p;
      const day = String(v.visit_date).slice(0, 10);
      const cur = dailyMap.get(day) ?? { revenue: 0, visits: 0 };
      cur.revenue += t;
      cur.visits += 1;
      dailyMap.set(day, cur);
    }

    const testsStats = this.store.queryOne<{ total: number; completed: number }>(
      `SELECT COUNT(*) as total, SUM(CASE WHEN vt.status = 'completed' THEN 1 ELSE 0 END) as completed
       FROM visit_tests vt JOIN visits v ON v.id = vt.visit_id
       WHERE vt.deleted_at IS NULL AND v.deleted_at IS NULL ${cutoff ? 'AND substr(v.visit_date, 1, 10) >= ?' : ''}`,
      cutoff ? [cutoff] : [],
    );

    const paymentByMode = this.store
      .queryAll<{ mode: string; amt: number }>(
        `SELECT mode, SUM(CASE WHEN is_refund = 1 THEN -amount ELSE amount END) as amt
         FROM payments WHERE deleted_at IS NULL ${cutoff ? 'AND substr(paid_at, 1, 10) >= ?' : ''}
         GROUP BY mode`,
        cutoff ? [cutoff] : [],
      )
      .map((r) => ({ mode: r.mode, amount: Math.round(Number(r.amt ?? 0) * 100) / 100 }));

    const topTests = this.store
      .queryAll<{ name: string; cnt: number; rev: number }>(
        `SELECT vt.group_name as name, COUNT(*) as cnt, SUM(vt.mrp) as rev
         FROM visit_tests vt JOIN visits v ON v.id = vt.visit_id
         WHERE vt.deleted_at IS NULL AND v.deleted_at IS NULL ${cutoff ? 'AND substr(v.visit_date, 1, 10) >= ?' : ''}
         GROUP BY vt.group_name ORDER BY cnt DESC LIMIT 10`,
        cutoff ? [cutoff] : [],
      )
      .map((r) => ({ name: r.name, count: Number(r.cnt), revenue: Math.round(Number(r.rev ?? 0) * 100) / 100 }));

    return {
      range,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalCollected: Math.round(totalCollected * 100) / 100,
      totalPending: Math.round(Math.max(0, totalRevenue - totalCollected) * 100) / 100,
      totalVisits: visits.length,
      totalTests: Number(testsStats?.total ?? 0),
      completedTests: Number(testsStats?.completed ?? 0),
      paymentByMode,
      topTests,
      dailyRevenue: Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, val]) => ({ date, revenue: Math.round(val.revenue * 100) / 100, visits: val.visits })),
    };
  }

  exportJsonBackup(): JsonBackupBundle {
    const tables: Record<string, Record<string, unknown>[]> = {};
    for (const table of BACKUP_TABLES) {
      tables[table] = this.store.queryAll<Record<string, unknown>>(`SELECT * FROM ${table}`);
    }
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      tables,
    };
  }

  restoreJsonBackup(bundle: JsonBackupBundle): void {
    if (
      !bundle ||
      bundle.version !== 1 ||
      !bundle.tables ||
      !Array.isArray(bundle.tables.settings) ||
      bundle.tables.settings.length === 0
    ) {
      throw new Error('Invalid Report-X JSON backup bundle (missing settings).');
    }
    this.store.createPreRestoreBackup();
    this.store.transaction(() => {
      for (const table of [...BACKUP_TABLES].reverse()) {
        this.store.run(`DELETE FROM ${table}`);
      }
      for (const table of BACKUP_TABLES) {
        const rows = bundle.tables[table] ?? [];
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const vals = cols.map((c) => (row[c] === undefined ? null : (row[c] as SqlValue)));
          this.store.run(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`, vals);
        }
      }
    });
  }

  private insertBillingItemAndExpandTests(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number },
    partnerPriceApplied: boolean,
    demographics: { age: number; ageUnit: RegisterVisitInput['patient']['ageUnit']; gender: Gender },
  ): void {
    const now = new Date().toISOString();
    const billingItemId = randomUUID();
    const ageDays = ageToDays(demographics.age, demographics.ageUnit);

    if (item.kind === 'group') {
      const grp = this.listTestGroups().find((g) => g.id === item.id);
      if (!grp) throw new Error(`Test group ${item.id} not found.`);
      const unitPrice = partnerPriceApplied && grp.partnerPrice > 0 ? grp.partnerPrice : grp.mrp;
      const itemDiscount = Math.min(unitPrice, Math.max(0, item.itemDiscount || 0));
      const netAmount = Math.max(0, unitPrice - itemDiscount);

      this.store.run(
        `INSERT INTO visit_billing_items (id, visit_id, item_type, ref_id, code, name, unit_price, item_discount, net_amount, created_at, updated_at, sync_dirty)
         VALUES (?, ?, 'group', ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [billingItemId, visitId, grp.id, grp.code, grp.name, unitPrice, itemDiscount, netAmount, now, now],
      );
      this.createVisitTestFromGroup(visitId, billingItemId, grp, unitPrice, ageDays, demographics.gender, now);
    } else {
      const pkg = this.listPackages().find((p) => p.id === item.id);
      if (!pkg) throw new Error(`Test package ${item.id} not found.`);
      const unitPrice = partnerPriceApplied && pkg.partnerPrice > 0 ? pkg.partnerPrice : pkg.mrp;
      const itemDiscount = Math.min(unitPrice, Math.max(0, item.itemDiscount || 0));
      const netAmount = Math.max(0, unitPrice - itemDiscount);

      this.store.run(
        `INSERT INTO visit_billing_items (id, visit_id, item_type, ref_id, code, name, unit_price, item_discount, net_amount, created_at, updated_at, sync_dirty)
         VALUES (?, ?, 'package', ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [billingItemId, visitId, pkg.id, pkg.code, pkg.name, unitPrice, itemDiscount, netAmount, now, now],
      );

      const allGroups = this.listTestGroups();
      for (const gid of pkg.groupIds) {
        const grp = allGroups.find((g) => g.id === gid);
        if (grp) {
          this.createVisitTestFromGroup(visitId, billingItemId, grp, grp.mrp, ageDays, demographics.gender, now);
        }
      }
    }
  }

  private createVisitTestFromGroup(
    visitId: string,
    billingItemId: string,
    grp: TestGroup,
    price: number,
    ageDays: number,
    gender: Gender,
    now: string,
  ): void {
    const visitTestId = randomUUID();
    this.store.run(
      `INSERT INTO visit_tests (
        id, visit_id, group_id, billing_item_id, group_code, group_name, category, sample_type, mrp,
        status, sample_collected, created_at, updated_at, sync_dirty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, 1)`,
      [visitTestId, visitId, grp.id, billingItemId, grp.code, grp.name, grp.category, grp.sampleType, price, now, now],
    );

    for (const param of grp.parameters) {
      const resolved = resolveReferenceRange(param.ranges, ageDays, gender);
      this.store.run(
        `INSERT INTO test_results (
          id, visit_test_id, parameter_id, parameter_code, parameter_name, section_heading, unit,
          input_type, options_json, formula, value, flag, ref_display, ref_low, ref_high, note,
          sort_order, created_at, updated_at, sync_dirty
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'normal', ?, ?, ?, '', ?, ?, ?, 1)`,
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

  private recalculateVisit(visitId: string): void {
    const visit = this.store.queryOne<Record<string, unknown>>('SELECT * FROM visits WHERE id = ?', [visitId]);
    if (!visit) return;

    const items = this.store.queryAll<{ unit_price: number; item_discount: number }>(
      'SELECT unit_price, item_discount FROM visit_billing_items WHERE visit_id = ? AND deleted_at IS NULL',
      [visitId],
    );
    const payments = this.store.queryAll<{ amount: number; is_refund: number }>(
      'SELECT amount, is_refund FROM payments WHERE visit_id = ? AND deleted_at IS NULL',
      [visitId],
    );
    const totals = calculateVisitTotals(
      items.map((i) => ({ unitPrice: Number(i.unit_price), itemDiscount: Number(i.item_discount) })),
      Number(visit.discount ?? 0),
      payments.map((p) => ({ amount: Number(p.amount), isRefund: Number(p.is_refund) === 1 })),
    );

    const tests = this.store.queryAll<{ status: string }>(
      'SELECT status FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
      [visitId],
    );
    let status: 'pending' | 'partial' | 'completed' = 'pending';
    if (tests.length > 0 && tests.every((t) => t.status === 'completed')) {
      status = 'completed';
    } else if (tests.some((t) => t.status === 'completed')) {
      status = 'partial';
    }

    this.store.run(
      'UPDATE visits SET subtotal = ?, total = ?, paid_amount = ?, status = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
      [totals.subtotal, totals.total, totals.paidAmount, status, new Date().toISOString(), visitId],
    );
  }

  private computeRangeCutoff(range: '7d' | '30d' | 'all'): string | null {
    if (range === 'all') return null;
    const days = range === '7d' ? 6 : 29;
    return toLocalDateStr(new Date(Date.now() - days * 86400000));
  }

  private mapPatientRow(r: Record<string, unknown>): Patient {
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

  private mapResultRow(r: Record<string, unknown>): TestResultEntry {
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
      value: String(r.value ?? ''),
      flag: String(r.flag ?? 'normal') as TestResultEntry['flag'],
      refDisplay: String(r.ref_display ?? ''),
      refLow: r.ref_low === null || r.ref_low === undefined ? null : Number(r.ref_low),
      refHigh: r.ref_high === null || r.ref_high === undefined ? null : Number(r.ref_high),
      note: String(r.note ?? ''),
      sortOrder: Number(r.sort_order ?? 0),
    };
  }
}
