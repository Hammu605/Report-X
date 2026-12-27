import { randomUUID } from 'node:crypto';
import type { SqlValue } from 'sql.js';
import { evaluateResultFlag, resolveReferenceRange } from '../../../src/shared/calculations';
import { resolvePartnerLinePrice } from '../../../src/shared/partnerPricing';
import type {
  Gender,
  GlobalSearchResult,
  Patient,
  Payment,
  PaymentInput,
  PreviousParamValue,
  PrintLayoutMode,
  RegisterVisitInput,
  ResultFlag,
  VisitBillingItem,
  VisitDetail,
  VisitListRow,
  VisitTestDetail,
} from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';
import type { CatalogueRepo } from './catalogueRepo';
import type { SettingsRepo } from './settingsRepo';
import {
  ageDemographicsDays,
  createVisitTestFromGroup,
  generateReportToken,
  mapPatientRow,
  mapRangeRows,
  mapResultRow,
  mapVisitsToListRows,
  recalculateVisitTotals,
  recordRecentHistory,
  toLocalIso,
  writeAuditLog,
} from './shared';

/** Manages patients, visit registrations, billing line items, payments, and visit edits/deletes. */
export class PatientsVisitsRepo {
  constructor(
    private readonly store: SqliteStore,
    private readonly settingsRepo: SettingsRepo,
    private readonly catalogueRepo: CatalogueRepo,
  ) {}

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
    return rows.map(mapPatientRow);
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
    return mapVisitsToListRows(this.store, visits);
  }

  registerVisit(input: RegisterVisitInput): VisitDetail {
    return this.store.transaction(() => {
      const localNow = toLocalIso();
      const visitDate = input.visitDate || localNow;
      const now = new Date().toISOString();
      const settings = this.settingsRepo.getSettings();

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
        this.store.run('UPDATE settings SET next_uid = next_uid + 1, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
          now,
          settings.id,
        ]);
      }

      const invoiceNo = `${settings.invoicePrefix}${settings.nextInvoiceNo}`;
      this.store.run('UPDATE settings SET next_invoice_no = next_invoice_no + 1, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
        now,
        settings.id,
      ]);

      let refererName = 'SELF';
      let resolvedRefererId: string | null = null;
      let partnerDiscountPercent = 0;
      if (input.refererId) {
        const ref = this.store.queryOne<{ id: string; name: string; partner_discount_percent: number }>(
          'SELECT id, name, partner_discount_percent FROM referers WHERE id = ? AND deleted_at IS NULL',
          [input.refererId],
        );
        if (ref) {
          resolvedRefererId = ref.id;
          refererName = ref.name;
          partnerDiscountPercent = Math.min(100, Math.max(0, Number(ref.partner_discount_percent ?? 0)));
        }
      } else if (input.customRefererName && input.customRefererName.trim()) {
        const clean = input.customRefererName.trim();
        refererName = clean.toUpperCase() === 'SELF' ? 'SELF' : clean;
      }

      const visitId = randomUUID();
      const reportToken = generateReportToken();
      const effectiveTaxMode = settings.taxEnabled && settings.taxMode ? settings.taxMode : 'exempt';
      const effectiveTaxPct = settings.taxEnabled ? Math.max(0, Number(settings.gstPercent) || 0) : 0;
      const defaultPrintMode: PrintLayoutMode =
        settings.printLayoutDefault === 'back_to_back' ? 'back_to_back' : 'separate';
      const doctorName = (input.doctorName ?? '').trim();
      const collectionSlot = (input.collectionSlot ?? '').trim();
      const collectionAddress = (input.collectionAddress ?? input.patient.address ?? '').trim();
      this.store.run(
        `INSERT INTO visits (
          id, patient_id, invoice_no, snap_uid, snap_title, snap_full_name, snap_age, snap_age_unit,
          snap_gender, snap_mobile, snap_email, snap_address, snap_care_of, referer_id, referer_name,
          doctor_name, partner_price_applied, is_home_collection, collection_slot, collection_address,
          subtotal, discount, tax_mode, tax_percent, tax_amount, total, paid_amount, visit_date, report_token,
          print_mode, status, created_at, updated_at, sync_dirty
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, 0, 0, ?, ?, ?, 'pending', ?, ?, 1)`,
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
          resolvedRefererId,
          refererName,
          doctorName,
          input.partnerPriceApplied ? 1 : 0,
          input.isHomeCollection ? 1 : 0,
          collectionSlot,
          collectionAddress,
          Math.max(0, input.visitDiscount || 0),
          effectiveTaxMode,
          effectiveTaxPct,
          visitDate,
          reportToken,
          defaultPrintMode,
          now,
          now,
        ],
      );

      if (refererName !== 'SELF') {
        recordRecentHistory(this.store, 'referred_by', refererName);
      }
      if (doctorName) {
        recordRecentHistory(this.store, 'doctor_name', doctorName);
      }
      if (input.isHomeCollection) {
        recordRecentHistory(this.store, 'collection_slot', collectionSlot);
        recordRecentHistory(this.store, 'collection_address', collectionAddress);
      }

      for (const item of input.items) {
        this.insertBillingItemAndExpandTests(
          visitId,
          item,
          input.partnerPriceApplied,
          {
            age: input.patient.age,
            ageUnit: input.patient.ageUnit,
            gender: input.patient.gender,
          },
          partnerDiscountPercent,
        );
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

      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(this.store, 'visit', visitId, 'REGISTERED', `Registered ${input.patient.fullName.trim()} (#${uid}) • ${invoiceNo}`);
      return this.getPatientDetail(visitId);
    });
  }

  addBillingItemToVisit(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number; unitPriceOverride?: number },
  ): VisitDetail {
    return this.store.transaction(() => {
      const visit = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM visits WHERE id = ? AND deleted_at IS NULL',
        [visitId],
      );
      if (!visit) throw new Error('Visit not found.');
      let partnerDiscountPercent = 0;
      if (visit.referer_id) {
        const ref = this.store.queryOne<{ partner_discount_percent: number }>(
          'SELECT partner_discount_percent FROM referers WHERE id = ? AND deleted_at IS NULL',
          [String(visit.referer_id)],
        );
        partnerDiscountPercent = Math.min(100, Math.max(0, Number(ref?.partner_discount_percent ?? 0)));
      }
      this.insertBillingItemAndExpandTests(
        visitId,
        item,
        Number(visit.partner_price_applied ?? 0) === 1,
        {
          age: Number(visit.snap_age ?? 0),
          ageUnit: String(visit.snap_age_unit ?? 'Years') as RegisterVisitInput['patient']['ageUnit'],
          gender: String(visit.snap_gender ?? 'Male') as Gender,
        },
        partnerDiscountPercent,
      );
      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(this.store, 'visit', visitId, 'BILLING_ITEM_ADDED', `Added ${item.kind} billing item`);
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
      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(this.store, 'visit', visitId, 'BILLING_ITEM_REMOVED', `Removed billing item ${billingItemId}`);
      return this.getPatientDetail(visitId);
    });
  }

  updateVisitDiscount(visitId: string, visitDiscount: number): VisitDetail {
    return this.store.transaction(() => {
      const netRow = this.store.queryOne<{ net_sum: number }>(
        'SELECT COALESCE(SUM(net_amount), 0) as net_sum FROM visit_billing_items WHERE visit_id = ? AND deleted_at IS NULL',
        [visitId],
      );
      const maxDiscount = Math.max(0, Number(netRow?.net_sum ?? 0));
      const safeDiscount = Math.min(maxDiscount, Math.max(0, Number(visitDiscount) || 0));
      this.store.run('UPDATE visits SET discount = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [
        safeDiscount,
        new Date().toISOString(),
        visitId,
      ]);
      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(this.store, 'visit', visitId, 'DISCOUNT_UPDATED', `Updated visit discount to ₹${safeDiscount}`);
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

      const paidAt = toLocalIso();
      const now = new Date().toISOString();
      this.store.run(
        `INSERT INTO payments (id, visit_id, amount, mode, is_refund, paid_at, note, created_at, updated_at, sync_dirty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          randomUUID(),
          visitId,
          amt,
          payment.mode ?? 'Cash',
          payment.isRefund ? 1 : 0,
          paidAt,
          payment.note ?? '',
          now,
          now,
        ],
      );
      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(
        this.store,
        'visit',
        visitId,
        payment.isRefund ? 'REFUND' : 'PAYMENT',
        `${payment.isRefund ? 'Refunded' : 'Collected'} ₹${amt.toFixed(2)} via ${payment.mode ?? 'Cash'}`,
      );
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
      'SELECT * FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC',
      [visitId],
    );
    const visitTests: VisitTestDetail[] = vtRows.map((vt, idx) => {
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
        nameOnReport: String(vt.name_on_report ?? ''),
        reportType: (String(vt.report_type ?? 'PARAMETERS') as VisitTestDetail['reportType']),
        plainTextContent: String(vt.plain_text_content ?? ''),
        startOnNewPage: Number(vt.start_on_new_page ?? 0) === 1,
        sortOrder: Number(vt.sort_order ?? idx + 1),
        category: String(vt.category ?? ''),
        sampleType: String(vt.sample_type ?? ''),
        defaultMethod: String(vt.default_method ?? ''),
        mrp: Number(vt.mrp ?? 0),
        status: String(vt.status ?? 'pending') as 'pending' | 'completed',
        approved: Number(vt.approved ?? 0) === 1,
        approvedAt: vt.approved_at ? String(vt.approved_at) : null,
        approvedBy: String(vt.approved_by ?? ''),
        sampleCollected: Number(vt.sample_collected ?? 0) === 1,
        sampleCollectedAt: vt.sample_collected_at ? String(vt.sample_collected_at) : null,
        collectedBy: String(vt.collected_by ?? ''),
        completedAt: vt.completed_at ? String(vt.completed_at) : null,
        remarks: String(vt.remarks ?? ''),
        results: resRows.map(mapResultRow),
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
      isHomeCollection: Number(v.is_home_collection ?? 0) === 1,
      collectionSlot: String(v.collection_slot ?? ''),
      collectionAddress: String(v.collection_address ?? ''),
      subtotal: Number(v.subtotal ?? 0),
      discount: Number(v.discount ?? 0),
      taxMode: (String(v.tax_mode ?? 'exempt') as VisitDetail['taxMode']),
      taxPercent: Number(v.tax_percent ?? 0),
      taxAmount: Number(v.tax_amount ?? 0),
      total,
      paidAmount,
      balance: Math.max(0, Math.round((total - paidAmount) * 100) / 100),
      visitDate: String(v.visit_date),
      reportToken: String(v.report_token ?? ''),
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

  /**
   * Returns historical non-empty parameter values from previous visits of the same patient,
   * keyed by parameter_id (most recent first, capped per parameter).
   */
  getPatientPreviousResults(
    patientId: string,
    excludeVisitId?: string,
  ): Record<string, PreviousParamValue[]> {
    const cleanPatientId = String(patientId ?? '').trim();
    if (!cleanPatientId) return {};
    const rows = this.store.queryAll<Record<string, unknown>>(
      `SELECT
         tr.parameter_id,
         tr.parameter_name,
         tr.value,
         tr.unit,
         tr.flag,
         v.id AS visit_id,
         v.invoice_no,
         v.visit_date,
         vt.completed_at
       FROM test_results tr
       JOIN visit_tests vt ON vt.id = tr.visit_test_id
       JOIN visits v ON v.id = vt.visit_id
       WHERE v.patient_id = ?
         ${excludeVisitId ? 'AND v.id != ?' : ''}
         AND v.deleted_at IS NULL
         AND vt.deleted_at IS NULL
         AND tr.deleted_at IS NULL
         AND TRIM(COALESCE(tr.value, '')) != ''
       ORDER BY COALESCE(vt.completed_at, v.visit_date) DESC, tr.created_at DESC
       LIMIT 250`,
      excludeVisitId ? [cleanPatientId, excludeVisitId] : [cleanPatientId],
    );

    const out: Record<string, PreviousParamValue[]> = {};
    for (const r of rows) {
      const paramId = String(r.parameter_id ?? '').trim();
      if (!paramId) continue;
      if (!out[paramId]) out[paramId] = [];
      if (out[paramId].length >= 6) continue;
      out[paramId].push({
        parameterId: paramId,
        parameterName: String(r.parameter_name ?? ''),
        value: String(r.value ?? ''),
        unit: String(r.unit ?? ''),
        flag: String(r.flag ?? 'normal') as ResultFlag,
        visitId: String(r.visit_id ?? ''),
        invoiceNo: String(r.invoice_no ?? ''),
        visitDate: String(r.visit_date ?? ''),
        reportedAt: r.completed_at ? String(r.completed_at) : undefined,
      });
    }
    return out;
  }

  updateVisitDetails(
    visitId: string,
    patch: {
      title?: string;
      fullName?: string;
      age?: number;
      ageUnit?: 'Years' | 'Months' | 'Days';
      gender?: Gender;
      mobile?: string;
      email?: string;
      address?: string;
      careOf?: string;
      refererId?: string;
      customRefererName?: string;
      doctorName?: string;
      isHomeCollection?: boolean;
      collectionSlot?: string;
      collectionAddress?: string;
      visitDate?: string;
      sampleCollectedAt?: string;
      completedAt?: string;
    },
  ): VisitDetail {
    return this.store.transaction(() => {
      const visit = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM visits WHERE id = ? AND deleted_at IS NULL',
        [visitId],
      );
      if (!visit) throw new Error('Visit not found');

      const now = new Date().toISOString();
      const patientId = String(visit.patient_id);
      const patientRow = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM patients WHERE id = ?',
        [patientId],
      );

      const nextTitle = patch.title !== undefined ? patch.title : String(visit.snap_title ?? '');
      const nextFullName = patch.fullName !== undefined ? patch.fullName.trim() : String(visit.snap_full_name ?? '');
      const nextAge = patch.age !== undefined ? Number(patch.age) : Number(visit.snap_age ?? 0);
      const nextAgeUnit = (patch.ageUnit !== undefined ? patch.ageUnit : String(visit.snap_age_unit ?? 'Years')) as
        | 'Years'
        | 'Months'
        | 'Days';
      const nextGender = (patch.gender !== undefined ? patch.gender : String(visit.snap_gender ?? 'Male')) as Gender;
      const nextMobile = patch.mobile !== undefined ? patch.mobile : String(visit.snap_mobile ?? '');
      const nextEmail = patch.email !== undefined ? patch.email : String(patientRow?.email ?? '');
      const nextAddress = patch.address !== undefined ? patch.address : String(patientRow?.address ?? '');
      const nextCareOf = patch.careOf !== undefined ? patch.careOf : String(patientRow?.care_of ?? '');

      let nextRefererId: string | null = visit.referer_id ? String(visit.referer_id) : null;
      let nextRefererName = String(visit.referer_name ?? 'SELF');
      if (patch.refererId !== undefined) {
        nextRefererId = patch.refererId || null;
        if (patch.refererId) {
          const ref = this.store.queryOne<Record<string, unknown>>(
            'SELECT name FROM referers WHERE id = ? AND deleted_at IS NULL',
            [patch.refererId],
          );
          nextRefererName = ref ? String(ref.name) : 'SELF';
        } else {
          const clean = patch.customRefererName?.trim() || '';
          nextRefererName = !clean || clean.toUpperCase() === 'SELF' ? 'SELF' : clean;
        }
      } else if (patch.customRefererName !== undefined) {
        nextRefererId = null;
        const clean = patch.customRefererName.trim();
        nextRefererName = !clean || clean.toUpperCase() === 'SELF' ? 'SELF' : clean;
      }

      const nextDoctorName = patch.doctorName !== undefined ? patch.doctorName : String(visit.doctor_name ?? '');
      const nextIsHome =
        patch.isHomeCollection !== undefined
          ? patch.isHomeCollection
            ? 1
            : 0
          : Number(visit.is_home_collection ?? 0);
      const nextSlot = patch.collectionSlot !== undefined ? patch.collectionSlot : String(visit.collection_slot ?? '');
      const nextColAddr =
        patch.collectionAddress !== undefined ? patch.collectionAddress : String(visit.collection_address ?? '');
      const nextVisitDate =
        patch.visitDate !== undefined && patch.visitDate.trim()
          ? patch.visitDate.trim()
          : String(visit.visit_date);

      this.store.run(
        `UPDATE patients SET title = ?, full_name = ?, age = ?, age_unit = ?, gender = ?, mobile = ?, email = ?, address = ?, care_of = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?`,
        [nextTitle, nextFullName, nextAge, nextAgeUnit, nextGender, nextMobile, nextEmail, nextAddress, nextCareOf, now, patientId],
      );

      this.store.run(
        `UPDATE visits SET snap_title = ?, snap_full_name = ?, snap_age = ?, snap_age_unit = ?, snap_gender = ?, snap_mobile = ?,
         snap_email = ?, snap_address = ?, snap_care_of = ?,
         referer_id = ?, referer_name = ?, doctor_name = ?, is_home_collection = ?, collection_slot = ?, collection_address = ?,
         visit_date = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?`,
        [
          nextTitle,
          nextFullName,
          nextAge,
          nextAgeUnit,
          nextGender,
          nextMobile,
          nextEmail,
          nextAddress,
          nextCareOf,
          nextRefererId,
          nextRefererName,
          nextDoctorName,
          nextIsHome,
          nextSlot,
          nextColAddr,
          nextVisitDate,
          now,
          visitId,
        ],
      );

      if (patch.sampleCollectedAt !== undefined && patch.sampleCollectedAt.trim()) {
        this.store.run(
          'UPDATE visit_tests SET sample_collected = 1, sample_collected_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL',
          [patch.sampleCollectedAt.trim(), now, visitId],
        );
      }

      if (patch.completedAt !== undefined && patch.completedAt.trim()) {
        this.store.run(
          'UPDATE visit_tests SET completed_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL',
          [patch.completedAt.trim(), now, visitId],
        );
      }

      const demographicsChanged =
        nextAge !== Number(visit.snap_age ?? 0) ||
        nextAgeUnit !== String(visit.snap_age_unit ?? 'Years') ||
        nextGender !== String(visit.snap_gender ?? 'Male');

      if (demographicsChanged) {
        const nextAgeDays = ageDemographicsDays(nextAge, nextAgeUnit);
        const unapprovedTests = this.store.queryAll<Record<string, unknown>>(
          'SELECT id FROM visit_tests WHERE visit_id = ? AND approved = 0 AND deleted_at IS NULL',
          [visitId],
        );
        for (const vt of unapprovedTests) {
          const results = this.store.queryAll<Record<string, unknown>>(
            'SELECT * FROM test_results WHERE visit_test_id = ? AND deleted_at IS NULL',
            [String(vt.id)],
          );
          for (const r of results) {
            const rangeRows = this.store.queryAll<Record<string, unknown>>(
              'SELECT * FROM parameter_reference_ranges WHERE parameter_id = ? AND deleted_at IS NULL',
              [String(r.parameter_id)],
            );
            const resolved = resolveReferenceRange(mapRangeRows(rangeRows), nextAgeDays, nextGender);
            const flag = evaluateResultFlag(String(r.value ?? ''), {
              low: resolved.low,
              high: resolved.high,
            });
            this.store.run(
              'UPDATE test_results SET ref_display = ?, ref_low = ?, ref_high = ?, flag = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
              [resolved.text, resolved.low ?? null, resolved.high ?? null, flag, now, String(r.id)],
            );
          }
        }
      }

      if (nextRefererName && nextRefererName !== 'SELF') {
        recordRecentHistory(this.store, 'referred_by', nextRefererName);
      }
      if (nextDoctorName) {
        recordRecentHistory(this.store, 'doctor_name', nextDoctorName);
      }
      if (nextIsHome === 1) {
        recordRecentHistory(this.store, 'collection_slot', nextSlot);
        recordRecentHistory(this.store, 'collection_address', nextColAddr);
      }

      writeAuditLog(this.store, 'visit', visitId, 'PATIENT_UPDATED', `Updated demographics/visit for ${nextFullName}`);
      return this.getPatientDetail(visitId);
    });
  }

  deleteVisit(visitId: string): void {
    this.store.transaction(() => {
      const now = new Date().toISOString();
      this.store.run('UPDATE visits SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, now, visitId]);
      this.store.run('UPDATE visit_billing_items SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ?', [
        now,
        now,
        visitId,
      ]);
      this.store.run('UPDATE payments SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ?', [
        now,
        now,
        visitId,
      ]);
      this.store.run(
        'UPDATE test_results SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_test_id IN (SELECT id FROM visit_tests WHERE visit_id = ?)',
        [now, now, visitId],
      );
      this.store.run('UPDATE visit_tests SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ?', [
        now,
        now,
        visitId,
      ]);
      writeAuditLog(this.store, 'visit', visitId, 'VISIT_DELETED', `Soft-deleted visit ${visitId}`);
    });
  }

  reorderVisitTests(
    visitId: string,
    visitTestId: string | null,
    direction: 'top' | 'up' | 'down' | 'bottom' | 'reset',
  ): VisitDetail {
    return this.store.transaction(() => {
      const now = new Date().toISOString();
      const rows = this.store.queryAll<{ id: string }>(
        direction === 'reset'
          ? 'SELECT id FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY created_at ASC, rowid ASC'
          : 'SELECT id FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC, rowid ASC',
        [visitId],
      );
      const ids = rows.map((r) => String(r.id));
      if (ids.length > 0 && direction !== 'reset' && visitTestId) {
        const idx = ids.indexOf(visitTestId);
        if (idx !== -1) {
          const [item] = ids.splice(idx, 1);
          if (direction === 'top') ids.unshift(item);
          else if (direction === 'bottom') ids.push(item);
          else if (direction === 'up') ids.splice(Math.max(0, idx - 1), 0, item);
          else if (direction === 'down') ids.splice(Math.min(ids.length, idx + 1), 0, item);
        }
      }
      ids.forEach((id, i) => {
        this.store.run('UPDATE visit_tests SET sort_order = ?, updated_at = ?, sync_dirty = 1 WHERE id = ? AND visit_id = ?', [
          i + 1,
          now,
          id,
          visitId,
        ]);
      });
      this.store.run('UPDATE visits SET updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, visitId]);
      return this.getPatientDetail(visitId);
    });
  }

  private insertBillingItemAndExpandTests(
    visitId: string,
    item: { kind: 'group' | 'package'; id: string; itemDiscount: number; unitPriceOverride?: number },
    partnerPriceApplied: boolean,
    demographics: { age: number; ageUnit: RegisterVisitInput['patient']['ageUnit']; gender: Gender },
    partnerDiscountPercent = 0,
  ): void {
    const now = new Date().toISOString();
    const billingItemId = randomUUID();
    const ageDays = ageDemographicsDays(demographics.age, demographics.ageUnit);

    if (item.kind === 'group') {
      const grp = this.catalogueRepo.listTestGroups().find((g) => g.id === item.id);
      if (!grp) throw new Error(`Test group ${item.id} not found.`);
      const computed = resolvePartnerLinePrice(grp.mrp, grp.partnerPrice, partnerPriceApplied, partnerDiscountPercent).unitPrice;
      const unitPrice =
        item.unitPriceOverride !== undefined && Number.isFinite(Number(item.unitPriceOverride))
          ? Math.max(0, Number(item.unitPriceOverride))
          : computed;
      const itemDiscount = Math.min(unitPrice, Math.max(0, item.itemDiscount || 0));
      const netAmount = Math.max(0, unitPrice - itemDiscount);

      this.store.run(
        `INSERT INTO visit_billing_items (id, visit_id, item_type, ref_id, code, name, unit_price, item_discount, net_amount, created_at, updated_at, sync_dirty)
         VALUES (?, ?, 'group', ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [billingItemId, visitId, grp.id, grp.code, grp.name, unitPrice, itemDiscount, netAmount, now, now],
      );
      createVisitTestFromGroup(this.store, visitId, billingItemId, grp, unitPrice, ageDays, demographics.gender, now);
    } else {
      const pkg = this.catalogueRepo.listPackages().find((p) => p.id === item.id);
      if (!pkg) throw new Error(`Test package ${item.id} not found.`);
      const computed = resolvePartnerLinePrice(pkg.mrp, pkg.partnerPrice, partnerPriceApplied, partnerDiscountPercent).unitPrice;
      const unitPrice =
        item.unitPriceOverride !== undefined && Number.isFinite(Number(item.unitPriceOverride))
          ? Math.max(0, Number(item.unitPriceOverride))
          : computed;
      const itemDiscount = Math.min(unitPrice, Math.max(0, item.itemDiscount || 0));
      const netAmount = Math.max(0, unitPrice - itemDiscount);

      this.store.run(
        `INSERT INTO visit_billing_items (id, visit_id, item_type, ref_id, code, name, unit_price, item_discount, net_amount, created_at, updated_at, sync_dirty)
         VALUES (?, ?, 'package', ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [billingItemId, visitId, pkg.id, pkg.code, pkg.name, unitPrice, itemDiscount, netAmount, now, now],
      );

      const allGroups = this.catalogueRepo.listTestGroups();
      for (const gid of pkg.groupIds) {
        const grp = allGroups.find((g) => g.id === gid);
        if (grp) {
          createVisitTestFromGroup(this.store, visitId, billingItemId, grp, grp.mrp, ageDays, demographics.gender, now);
        }
      }
    }
  }
}
