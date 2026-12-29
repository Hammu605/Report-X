import { randomUUID } from 'node:crypto';
import { isRefererRecoveryExpired } from '../../../src/shared/partnerPricing';
import type {
  LabSettings,
  Patient,
  PaymentMode,
  PrintLayoutMode,
  QcControl,
  QcEntry,
  RecentHistoryScope,
  Referer,
  ReportType,
  SyncBundleCleanTargets,
  SyncBundlePayload,
  SyncEntityRef,
  SyncPackageBundle,
  SyncTestGroupBundle,
  SyncVisitBundle,
  TaxMode,
} from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';
import type { SettingsRepo } from './settingsRepo';
import {
  generateReportToken,
  getRecentHistoryMap,
  listRecentHistory,
  mapPatientRow,
  mapResultRow,
  mergeRecentHistoryMap,
  recalculateVisitTotals,
} from './shared';

/** Manages offline-first recent history (FIFO max 10) and atomic Firestore delta export/merge. */
export class SyncRepo {
  constructor(
    private readonly store: SqliteStore,
    private readonly settingsRepo: SettingsRepo,
  ) {}

  listRecentHistory(scope: RecentHistoryScope): string[] {
    return listRecentHistory(this.store, scope);
  }

  getSyncState(key: string): string | null {
    const row = this.store.queryOne<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', [key]);
    return row ? String(row.value) : null;
  }

  setSyncState(key: string, value: string): void {
    this.store.run(
      `INSERT INTO sync_state (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [key, value],
    );
    this.store.persist();
  }

  rotateVisitReportToken(visitId: string): string {
    const newToken = generateReportToken();
    const now = new Date().toISOString();
    this.store.run(
      'UPDATE visits SET report_token = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
      [newToken, now, visitId],
    );
    this.store.persist();
    return newToken;
  }

  exportDirtySyncBundle(): SyncBundlePayload {
    const settingsRow = this.store.queryOne<Record<string, unknown>>('SELECT * FROM settings WHERE sync_dirty = 1 LIMIT 1');
    const settings = settingsRow ? this.settingsRepo.getSettings() : null;

    const categoryRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM test_categories WHERE sync_dirty = 1',
    );
    const categories = categoryRows.map((c) => ({
      id: String(c.id),
      name: String(c.name),
      sortOrder: Number(c.sort_order ?? 0),
      createdAt: String(c.created_at),
      updatedAt: String(c.updated_at),
      deletedAt: c.deleted_at ? String(c.deleted_at) : null,
    }));

    const refererRows = this.store.queryAll<Record<string, unknown>>('SELECT * FROM referers WHERE sync_dirty = 1');
    const referers = refererRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      refererType: (String(r.referer_type ?? 'Doctor') as Referer['refererType']),
      phone: String(r.phone ?? ''),
      email: String(r.email ?? ''),
      address: String(r.address ?? ''),
      clinic: String(r.clinic ?? ''),
      commissionPercent: Number(r.commission_percent ?? 0),
      notes: String(r.notes ?? ''),
      showNameInReport: Number(r.show_name_in_report ?? 1) === 1,
      partnerPriceEnabled: Number(r.partner_price_enabled ?? 0) === 1,
      partnerDiscountPercent: Number(r.partner_discount_percent ?? 0),
      letterheadEnabled: Number(r.letterhead_enabled ?? 0) === 1,
      letterheadDataUrl: String(r.letterhead_data_url ?? ''),
      letterheadFilesJson: String(r.letterhead_files_json ?? '[]'),
      letterheadHeaderCm: Number(r.letterhead_header_cm ?? 4.0),
      letterheadFooterCm: Number(r.letterhead_footer_cm ?? 2.5),
      partnerBookingEnabled: Number(r.partner_booking_enabled ?? 0) === 1,
      partnerLoginEnabled: Number(r.partner_login_enabled ?? 0) === 1,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    }));

    // Collect test_groups directly dirty OR having dirty child parameters/ranges
    const dirtyGroupIds = new Set<string>(
      this.store.queryAll<{ id: string }>('SELECT id FROM test_groups WHERE sync_dirty = 1').map((r) => String(r.id)),
    );
    const dirtyParamGroupIds = this.store.queryAll<{ group_id: string }>(
      `SELECT DISTINCT p.group_id FROM test_parameters p
       LEFT JOIN parameter_reference_ranges r ON r.parameter_id = p.id
       WHERE p.sync_dirty = 1 OR r.sync_dirty = 1`,
    );
    for (const r of dirtyParamGroupIds) dirtyGroupIds.add(String(r.group_id));

    const testGroups: SyncTestGroupBundle[] = [];
    for (const gid of dirtyGroupIds) {
      const g = this.store.queryOne<Record<string, unknown>>('SELECT * FROM test_groups WHERE id = ?', [gid]);
      if (!g) continue;
      const paramRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM test_parameters WHERE group_id = ? ORDER BY sort_order ASC',
        [gid],
      );
      const parameters = paramRows.map((p) => {
        const rangeRows = this.store.queryAll<Record<string, unknown>>(
          'SELECT * FROM parameter_reference_ranges WHERE parameter_id = ?',
          [String(p.id)],
        );
        return {
          id: String(p.id),
          code: String(p.code),
          sectionHeading: String(p.section_heading ?? ''),
          name: String(p.name),
          unit: String(p.unit ?? ''),
          inputType: String(p.input_type ?? 'numeric') as 'numeric' | 'text' | 'select',
          options: JSON.parse(String(p.options_json ?? '[]')),
          formula: String(p.formula ?? ''),
          formulaDecimals: p.formula_decimals === null || p.formula_decimals === undefined ? null : Number(p.formula_decimals),
          isSectionLabel: Number(p.is_section_label ?? 0) === 1,
          interpretationHtml: String(p.interpretation_html ?? ''),
          method: String(p.method ?? ''),
          sortOrder: Number(p.sort_order ?? 0),
          createdAt: String(p.created_at),
          updatedAt: String(p.updated_at),
          deletedAt: p.deleted_at ? String(p.deleted_at) : null,
          ranges: rangeRows.map((rr) => ({
            id: String(rr.id),
            gender: String(rr.gender ?? 'Any') as 'Any' | 'Male' | 'Female' | 'Other',
            ageMinDays: Number(rr.age_min_days ?? 0),
            ageMaxDays: Number(rr.age_max_days ?? 45000),
            low: rr.low === null || rr.low === undefined ? null : Number(rr.low),
            high: rr.high === null || rr.high === undefined ? null : Number(rr.high),
            displayText: String(rr.display_text ?? ''),
            createdAt: String(rr.created_at),
            updatedAt: String(rr.updated_at),
            deletedAt: rr.deleted_at ? String(rr.deleted_at) : null,
          })),
        };
      });

      testGroups.push({
        id: String(g.id),
        code: String(g.code),
        name: String(g.name),
        nameOnReport: String(g.name_on_report ?? ''),
        reportType: String(g.report_type ?? 'PARAMETERS') as ReportType,
        defaultPlainText: String(g.default_plain_text ?? ''),
        category: String(g.category ?? ''),
        mrp: Number(g.mrp ?? 0),
        partnerPrice: Number(g.partner_price ?? 0),
        sampleType: String(g.sample_type ?? ''),
        defaultMethod: String(g.default_method ?? ''),
        defaultRemarks: String(g.default_remarks ?? ''),
        active: Number(g.active ?? 1) === 1,
        createdAt: String(g.created_at),
        updatedAt: String(g.updated_at),
        deletedAt: g.deleted_at ? String(g.deleted_at) : null,
        parameters,
      });
    }

    const pkgRows = this.store.queryAll<Record<string, unknown>>(
      `SELECT DISTINCT tp.* FROM test_packages tp
       LEFT JOIN package_items pi ON pi.package_id = tp.id
       WHERE tp.sync_dirty = 1 OR pi.sync_dirty = 1`,
    );
    const testPackages: SyncPackageBundle[] = pkgRows.map((p) => {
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
        active: Number(p.active ?? 1) === 1,
        groupIds: items.map((i) => String(i.group_id)),
        createdAt: String(p.created_at),
        updatedAt: String(p.updated_at),
        deletedAt: p.deleted_at ? String(p.deleted_at) : null,
      };
    });

    const patientRows = this.store.queryAll<Record<string, unknown>>('SELECT * FROM patients WHERE sync_dirty = 1');
    const patients = patientRows.map((p) => ({
      ...mapPatientRow(p),
      deletedAt: p.deleted_at ? String(p.deleted_at) : null,
    }));

    const dirtyVisitIds = new Set<string>(
      this.store.queryAll<{ id: string }>('SELECT id FROM visits WHERE sync_dirty = 1').map((r) => String(r.id)),
    );
    for (const q of [
      'SELECT DISTINCT visit_id FROM visit_billing_items WHERE sync_dirty = 1',
      'SELECT DISTINCT visit_id FROM visit_tests WHERE sync_dirty = 1',
      'SELECT DISTINCT visit_id FROM payments WHERE sync_dirty = 1',
      'SELECT DISTINCT vt.visit_id FROM test_results tr JOIN visit_tests vt ON vt.id = tr.visit_test_id WHERE tr.sync_dirty = 1',
    ]) {
      for (const r of this.store.queryAll<{ visit_id: string }>(q)) {
        dirtyVisitIds.add(String(r.visit_id));
      }
    }

    const visits: SyncVisitBundle[] = [];
    for (const vid of dirtyVisitIds) {
      const v = this.store.queryOne<Record<string, unknown>>('SELECT * FROM visits WHERE id = ?', [vid]);
      if (!v) continue;
      const billingRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM visit_billing_items WHERE visit_id = ?',
        [vid],
      );
      const vtRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM visit_tests WHERE visit_id = ? ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC',
        [vid],
      );
      const payRows = this.store.queryAll<Record<string, unknown>>(
        'SELECT * FROM payments WHERE visit_id = ? ORDER BY paid_at ASC',
        [vid],
      );

      visits.push({
        id: String(v.id),
        patientId: String(v.patient_id),
        invoiceNo: String(v.invoice_no),
        reportToken: String(v.report_token ?? ''),
        snapUid: String(v.snap_uid),
        snapTitle: String(v.snap_title ?? ''),
        snapFullName: String(v.snap_full_name),
        snapAge: Number(v.snap_age ?? 0),
        snapAgeUnit: String(v.snap_age_unit ?? 'Years') as SyncVisitBundle['snapAgeUnit'],
        snapGender: String(v.snap_gender ?? 'Male') as SyncVisitBundle['snapGender'],
        snapMobile: String(v.snap_mobile ?? ''),
        snapEmail: String(v.snap_email ?? ''),
        snapAddress: String(v.snap_address ?? ''),
        snapCareOf: String(v.snap_care_of ?? ''),
        refererId: v.referer_id ? String(v.referer_id) : null,
        refererName: String(v.referer_name ?? 'SELF'),
        doctorName: String(v.doctor_name ?? ''),
        partnerPriceApplied: Number(v.partner_price_applied ?? 0) === 1,
        isHomeCollection: Number(v.is_home_collection ?? 0) === 1,
        collectionSlot: String(v.collection_slot ?? ''),
        collectionAddress: String(v.collection_address ?? ''),
        subtotal: Number(v.subtotal ?? 0),
        discount: Number(v.discount ?? 0),
        taxMode: String(v.tax_mode ?? 'exempt') as TaxMode,
        taxPercent: Number(v.tax_percent ?? 0),
        taxAmount: Number(v.tax_amount ?? 0),
        total: Number(v.total ?? 0),
        paidAmount: Number(v.paid_amount ?? 0),
        visitDate: String(v.visit_date),
        printMode: String(v.print_mode ?? 'separate') as PrintLayoutMode,
        status: String(v.status ?? 'pending') as SyncVisitBundle['status'],
        createdAt: String(v.created_at),
        updatedAt: String(v.updated_at),
        deletedAt: v.deleted_at ? String(v.deleted_at) : null,
        billingItems: billingRows.map((b) => ({
          id: String(b.id),
          itemType: String(b.item_type) as 'group' | 'package',
          refId: String(b.ref_id),
          code: String(b.code),
          name: String(b.name),
          unitPrice: Number(b.unit_price ?? 0),
          itemDiscount: Number(b.item_discount ?? 0),
          netAmount: Number(b.net_amount ?? 0),
          createdAt: String(b.created_at),
          updatedAt: String(b.updated_at),
          deletedAt: b.deleted_at ? String(b.deleted_at) : null,
        })),
        visitTests: vtRows.map((vt) => {
          const resRows = this.store.queryAll<Record<string, unknown>>(
            'SELECT * FROM test_results WHERE visit_test_id = ? ORDER BY sort_order ASC',
            [String(vt.id)],
          );
          return {
            id: String(vt.id),
            groupId: String(vt.group_id),
            billingItemId: String(vt.billing_item_id),
            groupCode: String(vt.group_code),
            groupName: String(vt.group_name),
            nameOnReport: String(vt.name_on_report ?? ''),
            reportType: String(vt.report_type ?? 'PARAMETERS') as ReportType,
            plainTextContent: String(vt.plain_text_content ?? ''),
            startOnNewPage: Number(vt.start_on_new_page ?? 0) === 1,
            sortOrder: Number(vt.sort_order ?? 0),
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
            createdAt: String(vt.created_at),
            updatedAt: String(vt.updated_at),
            deletedAt: vt.deleted_at ? String(vt.deleted_at) : null,
            results: resRows.map((r) => {
              const mapped = mapResultRow(r);
              return {
                ...mapped,
                refLow: mapped.refLow ?? null,
                refHigh: mapped.refHigh ?? null,
                createdAt: String(r.created_at),
                updatedAt: String(r.updated_at),
                deletedAt: r.deleted_at ? String(r.deleted_at) : null,
              };
            }),
          };
        }),
        payments: payRows.map((p) => ({
          id: String(p.id),
          amount: Number(p.amount ?? 0),
          mode: String(p.mode ?? 'Cash') as PaymentMode,
          isRefund: Number(p.is_refund ?? 0) === 1,
          paidAt: String(p.paid_at),
          note: String(p.note ?? ''),
          createdAt: String(p.created_at),
          updatedAt: String(p.updated_at),
          deletedAt: p.deleted_at ? String(p.deleted_at) : null,
        })),
      });
    }

    const qcControlRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM qc_controls WHERE sync_dirty = 1',
    );
    const qcControls = qcControlRows.map((r) => ({
      id: String(r.id),
      testName: String(r.test_name),
      parameterName: String(r.parameter_name),
      controlLevel: String(r.control_level ?? 'Normal'),
      lotNumber: String(r.lot_number ?? ''),
      unit: String(r.unit ?? ''),
      targetMean: Number(r.target_mean ?? 0),
      sd: Number(r.sd ?? 1),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    }));

    const qcEntryRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM qc_entries WHERE sync_dirty = 1',
    );
    const qcEntries = qcEntryRows.map((r) => ({
      id: String(r.id),
      controlId: String(r.control_id),
      measuredValue: Number(r.measured_value ?? 0),
      zScore: Number(r.z_score ?? 0),
      status: String(r.status ?? 'in_control') as QcEntry['status'],
      runDate: String(r.run_date),
      note: String(r.note ?? ''),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      deletedAt: r.deleted_at ? String(r.deleted_at) : null,
    }));

    const recentHistory = getRecentHistoryMap(this.store);
    const cleanTargets: SyncBundleCleanTargets = {
      settingsUpdatedAt: settings ? settings.updatedAt : null,
      categories: categories.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
      referers: referers.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
      testGroups: testGroups.map((x) => {
        const allTimestamps = [
          x.updatedAt,
          ...x.parameters.map((p) => p.updatedAt),
          ...x.parameters.flatMap((p) => p.ranges.map((r) => r.updatedAt)),
        ];
        const maxAt = allTimestamps.sort().pop() || x.updatedAt;
        return { id: x.id, updatedAt: maxAt };
      }),
      testPackages: testPackages.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
      patients: patients.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
      visits: visits.map((x) => {
        const allTimestamps = [
          x.updatedAt,
          ...x.billingItems.map((b) => b.updatedAt),
          ...x.visitTests.map((vt) => vt.updatedAt),
          ...x.visitTests.flatMap((vt) => vt.results.map((r) => r.updatedAt)),
          ...x.payments.map((p) => p.updatedAt),
        ];
        const maxAt = allTimestamps.sort().pop() || x.updatedAt;
        return { id: x.id, updatedAt: maxAt };
      }),
      qcControls: qcControls.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
      qcEntries: qcEntries.map((x) => ({ id: x.id, updatedAt: x.updatedAt })),
    };

    return {
      settings,
      categories,
      referers,
      testGroups,
      testPackages,
      patients,
      visits,
      qcControls,
      qcEntries,
      recentHistory,
      cleanTargets,
    };
  }

  markSyncBundleClean(targets: SyncBundleCleanTargets): void {
    this.store.transaction(() => {
      if (targets.settingsUpdatedAt) {
        this.store.run('UPDATE settings SET sync_dirty = 0 WHERE updated_at <= ?', [targets.settingsUpdatedAt]);
      }
      const cleanTable = (table: string, refs: SyncEntityRef[]) => {
        for (const r of refs) {
          this.store.run(`UPDATE ${table} SET sync_dirty = 0 WHERE id = ? AND updated_at <= ?`, [r.id, r.updatedAt]);
        }
      };
      cleanTable('test_categories', targets.categories);
      cleanTable('referers', targets.referers);
      cleanTable('test_groups', targets.testGroups);
      for (const g of targets.testGroups) {
        this.store.run('UPDATE test_parameters SET sync_dirty = 0 WHERE group_id = ? AND updated_at <= ?', [
          g.id,
          g.updatedAt,
        ]);
        this.store.run(
          `UPDATE parameter_reference_ranges SET sync_dirty = 0
           WHERE parameter_id IN (SELECT id FROM test_parameters WHERE group_id = ?) AND updated_at <= ?`,
          [g.id, g.updatedAt],
        );
      }
      cleanTable('test_packages', targets.testPackages);
      for (const p of targets.testPackages) {
        this.store.run('UPDATE package_items SET sync_dirty = 0 WHERE package_id = ? AND updated_at <= ?', [
          p.id,
          p.updatedAt,
        ]);
      }
      cleanTable('patients', targets.patients);
      cleanTable('visits', targets.visits);
      for (const v of targets.visits) {
        this.store.run('UPDATE visit_billing_items SET sync_dirty = 0 WHERE visit_id = ? AND updated_at <= ?', [
          v.id,
          v.updatedAt,
        ]);
        this.store.run('UPDATE visit_tests SET sync_dirty = 0 WHERE visit_id = ? AND updated_at <= ?', [
          v.id,
          v.updatedAt,
        ]);
        this.store.run('UPDATE payments SET sync_dirty = 0 WHERE visit_id = ? AND updated_at <= ?', [
          v.id,
          v.updatedAt,
        ]);
        this.store.run(
          `UPDATE test_results SET sync_dirty = 0
           WHERE visit_test_id IN (SELECT id FROM visit_tests WHERE visit_id = ?) AND updated_at <= ?`,
          [v.id, v.updatedAt],
        );
      }
      cleanTable('qc_controls', targets.qcControls);
      cleanTable('qc_entries', targets.qcEntries);
    });
  }

  applyRemoteSyncBundle(bundle: Partial<SyncBundlePayload>): { appliedCount: number } {
    let appliedCount = 0;
    this.store.transaction(() => {
      if (bundle.settings) {
        const local = this.settingsRepo.getSettings();
        const remote = bundle.settings;
        const maxNextUid = Math.max(Number(local.nextUid || 45001), Number(remote.nextUid || 45001));
        const maxNextInv = Math.max(Number(local.nextInvoiceNo || 1001), Number(remote.nextInvoiceNo || 1001));

        const settingsRow = this.store.queryOne<{ created_at: string; updated_at: string }>(
          'SELECT created_at, updated_at FROM settings WHERE id = ?',
          [local.id],
        );
        const isUntouchedDefault = Boolean(
          settingsRow && settingsRow.created_at === settingsRow.updated_at,
        );
        const localCounterAhead =
          maxNextUid > Number(remote.nextUid || 45001) || maxNextInv > Number(remote.nextInvoiceNo || 1001);

        if (isUntouchedDefault || !local.updatedAt || (remote.updatedAt && remote.updatedAt >= local.updatedAt)) {
          const { id: _ignoreId, ...rest } = remote;
          this.settingsRepo.updateSettings(
            {
              ...rest,
              nextUid: maxNextUid,
              nextInvoiceNo: maxNextInv,
            } as Partial<LabSettings>,
            { skipPersist: true },
          );
          // Preserve sync_dirty = 1 if local counters exceeded remote so the higher counters sync back to cloud
          this.store.run('UPDATE settings SET updated_at = ?, sync_dirty = ? WHERE id = ?', [
            localCounterAhead ? new Date().toISOString() : remote.updatedAt || local.updatedAt,
            localCounterAhead ? 1 : 0,
            local.id,
          ]);
          appliedCount += 1;
        } else if (maxNextUid > local.nextUid || maxNextInv > local.nextInvoiceNo) {
          this.store.run('UPDATE settings SET next_uid = ?, next_invoice_no = ?, sync_dirty = 1 WHERE id = ?', [
            maxNextUid,
            maxNextInv,
            local.id,
          ]);
          appliedCount += 1;
        }
      }

      for (const cat of bundle.categories ?? []) {
        const byId = this.store.queryOne<{ id: string; updated_at: string }>(
          'SELECT id, updated_at FROM test_categories WHERE id = ?',
          [cat.id],
        );
        const byName = !byId
          ? this.store.queryOne<{ id: string; updated_at: string }>(
              'SELECT id, updated_at FROM test_categories WHERE LOWER(name) = LOWER(?)',
              [cat.name],
            )
          : null;
        const existing = byId ?? byName;
        if (existing && String(existing.updated_at) >= cat.updatedAt) continue;
        if (byName && byName.id !== cat.id) {
          this.store.run('DELETE FROM test_categories WHERE id = ?', [byName.id]);
        }
        this.store.run(
          `INSERT INTO test_categories (id, name, sort_order, created_at, updated_at, deleted_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name, sort_order = excluded.sort_order,
             updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [cat.id, cat.name, cat.sortOrder, cat.createdAt, cat.updatedAt, cat.deletedAt],
        );
        appliedCount += 1;
      }

      for (const ref of bundle.referers ?? []) {
        if (ref.deletedAt && isRefererRecoveryExpired(ref.deletedAt)) {
          continue;
        }
        const existing = this.store.queryOne<{ updated_at: string }>(
          'SELECT updated_at FROM referers WHERE id = ?',
          [ref.id],
        );
        if (existing && String(existing.updated_at) >= ref.updatedAt) continue;
        this.store.run(
          `INSERT INTO referers (
             id, name, referer_type, phone, email, address, clinic, commission_percent, notes,
             show_name_in_report, partner_price_enabled, partner_discount_percent,
             letterhead_enabled, letterhead_data_url, letterhead_files_json, letterhead_header_cm, letterhead_footer_cm,
             partner_booking_enabled, partner_login_enabled,
             created_at, updated_at, deleted_at, sync_dirty
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name, referer_type = excluded.referer_type, phone = excluded.phone,
             email = excluded.email, address = excluded.address, clinic = excluded.clinic,
             commission_percent = excluded.commission_percent, notes = excluded.notes,
             show_name_in_report = excluded.show_name_in_report,
             partner_price_enabled = excluded.partner_price_enabled,
             partner_discount_percent = excluded.partner_discount_percent,
             letterhead_enabled = excluded.letterhead_enabled,
             letterhead_data_url = excluded.letterhead_data_url,
             letterhead_files_json = excluded.letterhead_files_json,
             letterhead_header_cm = excluded.letterhead_header_cm,
             letterhead_footer_cm = excluded.letterhead_footer_cm,
             partner_booking_enabled = excluded.partner_booking_enabled,
             partner_login_enabled = excluded.partner_login_enabled,
             updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [
            ref.id,
            ref.name,
            ref.refererType ?? 'Doctor',
            ref.phone,
            ref.email ?? '',
            ref.address ?? '',
            ref.clinic,
            ref.commissionPercent,
            ref.notes,
            ref.showNameInReport === false ? 0 : 1,
            ref.partnerPriceEnabled ? 1 : 0,
            Math.min(100, Math.max(0, Number(ref.partnerDiscountPercent) || 0)),
            ref.letterheadEnabled ? 1 : 0,
            ref.letterheadDataUrl ?? '',
            ref.letterheadFilesJson ?? '[]',
            Number(ref.letterheadHeaderCm ?? 4.0) || 4.0,
            Number(ref.letterheadFooterCm ?? 2.5) || 2.5,
            ref.partnerBookingEnabled ? 1 : 0,
            ref.partnerLoginEnabled ? 1 : 0,
            ref.createdAt,
            ref.updatedAt,
            ref.deletedAt,
          ],
        );
        appliedCount += 1;
      }

      for (const grp of bundle.testGroups ?? []) {
        if (this.upsertSyncedTestGroup(grp, false)) {
          appliedCount += 1;
        }
      }

      for (const pkg of bundle.testPackages ?? []) {
        const byId = this.store.queryOne<{ id: string; updated_at: string }>(
          'SELECT id, updated_at FROM test_packages WHERE id = ?',
          [pkg.id],
        );
        const byCode = !byId
          ? this.store.queryOne<{ id: string; updated_at: string }>(
              'SELECT id, updated_at FROM test_packages WHERE code = ?',
              [pkg.code],
            )
          : null;
        const existing = byId ?? byCode;
        if (existing && String(existing.updated_at) >= pkg.updatedAt) continue;
        if (byCode && byCode.id !== pkg.id) {
          this.store.run("UPDATE visit_billing_items SET ref_id = ? WHERE ref_id = ? AND item_type = 'package'", [
            pkg.id,
            byCode.id,
          ]);
          this.store.run('DELETE FROM package_items WHERE package_id = ?', [byCode.id]);
          this.store.run('DELETE FROM test_packages WHERE id = ?', [byCode.id]);
        }
        this.store.run(
          `INSERT INTO test_packages (id, code, name, description, mrp, partner_price, active, created_at, updated_at, deleted_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             code = excluded.code, name = excluded.name, description = excluded.description,
             mrp = excluded.mrp, partner_price = excluded.partner_price, active = excluded.active,
             updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [
            pkg.id,
            pkg.code,
            pkg.name,
            pkg.description,
            pkg.mrp,
            pkg.partnerPrice,
            pkg.active ? 1 : 0,
            pkg.createdAt,
            pkg.updatedAt,
            pkg.deletedAt,
          ],
        );
        this.store.run('DELETE FROM package_items WHERE package_id = ?', [pkg.id]);
        for (const gid of pkg.groupIds ?? []) {
          this.store.run(
            `INSERT INTO package_items (id, package_id, group_id, created_at, updated_at, sync_dirty)
             VALUES (?, ?, ?, ?, ?, 0)`,
            [`${pkg.id}:${gid}`, pkg.id, gid, pkg.createdAt, pkg.updatedAt],
          );
        }
        appliedCount += 1;
      }

      for (const pat of bundle.patients ?? []) {
        const existing = this.store.queryOne<{ updated_at: string }>(
          'SELECT updated_at FROM patients WHERE id = ?',
          [pat.id],
        );
        if (existing && String(existing.updated_at) >= pat.updatedAt) continue;
        this.store.run(
          `INSERT INTO patients (id, uid, title, full_name, age, age_unit, gender, mobile, email, address, care_of, created_at, updated_at, deleted_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             uid = excluded.uid, title = excluded.title, full_name = excluded.full_name,
             age = excluded.age, age_unit = excluded.age_unit, gender = excluded.gender,
             mobile = excluded.mobile, email = excluded.email, address = excluded.address,
             care_of = excluded.care_of, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [
            pat.id,
            pat.uid,
            pat.title,
            pat.fullName,
            pat.age,
            pat.ageUnit,
            pat.gender,
            pat.mobile,
            pat.email,
            pat.address,
            pat.careOf,
            pat.createdAt,
            pat.updatedAt,
            pat.deletedAt,
          ],
        );
        appliedCount += 1;
      }

      for (const v of bundle.visits ?? []) {
        const existing = this.store.queryOne<{ updated_at: string }>('SELECT updated_at FROM visits WHERE id = ?', [
          v.id,
        ]);
        const visitNewer = !existing || String(existing.updated_at) < v.updatedAt;
        let visitMutated = false;

        if (!existing || v.updatedAt >= String(existing.updated_at)) {
          if (visitNewer) {
            visitMutated = true;
          }
          this.store.run(
            `INSERT INTO visits (
               id, patient_id, invoice_no, snap_uid, snap_title, snap_full_name, snap_age, snap_age_unit,
               snap_gender, snap_mobile, snap_email, snap_address, snap_care_of, referer_id, referer_name,
               doctor_name, partner_price_applied, is_home_collection, collection_slot, collection_address,
               subtotal, discount, tax_mode, tax_percent, tax_amount, total, paid_amount, visit_date, report_token,
               print_mode, status, created_at, updated_at, deleted_at, sync_dirty
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
             ON CONFLICT(id) DO UPDATE SET
               snap_uid = excluded.snap_uid, snap_title = excluded.snap_title, snap_full_name = excluded.snap_full_name,
               snap_age = excluded.snap_age, snap_age_unit = excluded.snap_age_unit, snap_gender = excluded.snap_gender,
               snap_mobile = excluded.snap_mobile, snap_email = excluded.snap_email, snap_address = excluded.snap_address,
               snap_care_of = excluded.snap_care_of, referer_id = excluded.referer_id, referer_name = excluded.referer_name,
               doctor_name = excluded.doctor_name, partner_price_applied = excluded.partner_price_applied,
               is_home_collection = excluded.is_home_collection, collection_slot = excluded.collection_slot,
               collection_address = excluded.collection_address, subtotal = excluded.subtotal, discount = excluded.discount,
               tax_mode = excluded.tax_mode, tax_percent = excluded.tax_percent, tax_amount = excluded.tax_amount,
               total = excluded.total, paid_amount = excluded.paid_amount, visit_date = excluded.visit_date,
               report_token = excluded.report_token, print_mode = excluded.print_mode, status = excluded.status,
               updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0
             WHERE excluded.updated_at >= visits.updated_at`,
            [
              v.id,
              v.patientId,
              v.invoiceNo,
              v.snapUid,
              v.snapTitle,
              v.snapFullName,
              v.snapAge,
              v.snapAgeUnit,
              v.snapGender,
              v.snapMobile,
              v.snapEmail,
              v.snapAddress,
              v.snapCareOf,
              v.refererId,
              v.refererName,
              v.doctorName,
              v.partnerPriceApplied ? 1 : 0,
              v.isHomeCollection ? 1 : 0,
              v.collectionSlot,
              v.collectionAddress,
              v.subtotal,
              v.discount,
              v.taxMode,
              v.taxPercent,
              v.taxAmount,
              v.total,
              v.paidAmount,
              v.visitDate,
              v.reportToken,
              v.printMode,
              v.status,
              v.createdAt,
              v.updatedAt,
              v.deletedAt,
            ],
          );
        }

        // Per-child Last-Write-Wins merge so concurrent offline payments or results on the same visit survive
        for (const b of v.billingItems ?? []) {
          const ex = this.store.queryOne<{ updated_at: string }>('SELECT updated_at FROM visit_billing_items WHERE id = ?', [
            b.id,
          ]);
          if (ex && String(ex.updated_at) >= b.updatedAt) continue;
          visitMutated = true;
          this.store.run(
            `INSERT INTO visit_billing_items (id, visit_id, item_type, ref_id, code, name, unit_price, item_discount, net_amount, created_at, updated_at, deleted_at, sync_dirty)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
             ON CONFLICT(id) DO UPDATE SET
               item_type = excluded.item_type, ref_id = excluded.ref_id, code = excluded.code, name = excluded.name,
               unit_price = excluded.unit_price, item_discount = excluded.item_discount, net_amount = excluded.net_amount,
               updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
            [
              b.id,
              v.id,
              b.itemType,
              b.refId,
              b.code,
              b.name,
              b.unitPrice,
              b.itemDiscount,
              b.netAmount,
              b.createdAt,
              b.updatedAt,
              b.deletedAt,
            ],
          );
        }

        for (const vt of v.visitTests ?? []) {
          const exVt = this.store.queryOne<{ updated_at: string }>('SELECT updated_at FROM visit_tests WHERE id = ?', [
            vt.id,
          ]);
          if (!exVt || String(exVt.updated_at) < vt.updatedAt) {
            visitMutated = true;
            this.store.run(
              `INSERT INTO visit_tests (
                 id, visit_id, group_id, billing_item_id, group_code, group_name, name_on_report, report_type,
                 plain_text_content, start_on_new_page, sort_order, category, sample_type, default_method, mrp, status,
                 approved, approved_at, approved_by, sample_collected, sample_collected_at, collected_by,
                 completed_at, remarks, created_at, updated_at, deleted_at, sync_dirty
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET
                 group_code = excluded.group_code, group_name = excluded.group_name,
                 name_on_report = excluded.name_on_report, report_type = excluded.report_type,
                 plain_text_content = excluded.plain_text_content, start_on_new_page = excluded.start_on_new_page,
                 sort_order = excluded.sort_order,
                 status = excluded.status, approved = excluded.approved, approved_at = excluded.approved_at,
                 approved_by = excluded.approved_by, sample_collected = excluded.sample_collected,
                 sample_collected_at = excluded.sample_collected_at, collected_by = excluded.collected_by,
                 completed_at = excluded.completed_at, remarks = excluded.remarks,
                 updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
              [
                vt.id,
                v.id,
                vt.groupId,
                vt.billingItemId,
                vt.groupCode,
                vt.groupName,
                vt.nameOnReport,
                vt.reportType,
                vt.plainTextContent,
                vt.startOnNewPage ? 1 : 0,
                vt.sortOrder ?? 0,
                vt.category,
                vt.sampleType,
                vt.defaultMethod,
                vt.mrp,
                vt.status,
                vt.approved ? 1 : 0,
                vt.approvedAt,
                vt.approvedBy,
                vt.sampleCollected ? 1 : 0,
                vt.sampleCollectedAt,
                vt.collectedBy,
                vt.completedAt,
                vt.remarks,
                vt.createdAt,
                vt.updatedAt,
                vt.deletedAt,
              ],
            );
          }

          for (const r of vt.results ?? []) {
            const exR = this.store.queryOne<{ updated_at: string }>('SELECT updated_at FROM test_results WHERE id = ?', [
              r.id,
            ]);
            if (exR && String(exR.updated_at) >= r.updatedAt) continue;
            visitMutated = true;
            this.store.run(
              `INSERT INTO test_results (
                 id, visit_test_id, parameter_id, parameter_code, parameter_name, section_heading, unit,
                 input_type, options_json, formula, formula_decimals, is_section_label, interpretation_html,
                 value, flag, ref_display, ref_low, ref_high, note,
                 sort_order, created_at, updated_at, deleted_at, sync_dirty
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
               ON CONFLICT(id) DO UPDATE SET
                 formula_decimals = excluded.formula_decimals, is_section_label = excluded.is_section_label,
                 interpretation_html = excluded.interpretation_html,
                 value = excluded.value, flag = excluded.flag, ref_display = excluded.ref_display,
                 ref_low = excluded.ref_low, ref_high = excluded.ref_high, note = excluded.note,
                 updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
              [
                r.id,
                vt.id,
                r.parameterId,
                r.parameterCode,
                r.parameterName,
                r.sectionHeading,
                r.unit,
                r.inputType,
                JSON.stringify(r.options ?? []),
                r.formula,
                r.formulaDecimals ?? null,
                r.isSectionLabel ? 1 : 0,
                r.interpretationHtml ?? '',
                r.value,
                r.flag,
                r.refDisplay,
                r.refLow,
                r.refHigh,
                r.note,
                r.sortOrder,
                r.createdAt,
                r.updatedAt,
                r.deletedAt,
              ],
            );
          }
        }

        for (const p of v.payments ?? []) {
          const exP = this.store.queryOne<{ updated_at: string }>('SELECT updated_at FROM payments WHERE id = ?', [
            p.id,
          ]);
          if (exP && String(exP.updated_at) >= p.updatedAt) continue;
          visitMutated = true;
          this.store.run(
            `INSERT INTO payments (id, visit_id, amount, mode, is_refund, paid_at, note, created_at, updated_at, deleted_at, sync_dirty)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
             ON CONFLICT(id) DO UPDATE SET
               amount = excluded.amount, mode = excluded.mode, is_refund = excluded.is_refund,
               paid_at = excluded.paid_at, note = excluded.note,
               updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
            [
              p.id,
              v.id,
              p.amount,
              p.mode,
              p.isRefund ? 1 : 0,
              p.paidAt,
              p.note,
              p.createdAt,
              p.updatedAt,
              p.deletedAt,
            ],
          );
        }

        if (visitMutated) {
          recalculateVisitTotals(this.store, v.id);
          const mergedMax = [v.updatedAt, existing ? String(existing.updated_at) : ''].sort().pop() || v.updatedAt;
          this.store.run('UPDATE visits SET updated_at = ?, sync_dirty = 0 WHERE id = ?', [mergedMax, v.id]);
          appliedCount += 1;
        }
      }

      for (const qc of bundle.qcControls ?? []) {
        const existing = this.store.queryOne<{ updated_at: string }>(
          'SELECT updated_at FROM qc_controls WHERE id = ?',
          [qc.id],
        );
        if (existing && String(existing.updated_at) >= qc.updatedAt) continue;
        this.store.run(
          `INSERT INTO qc_controls (id, test_name, parameter_name, control_level, lot_number, unit, target_mean, sd, created_at, updated_at, deleted_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             test_name = excluded.test_name, parameter_name = excluded.parameter_name,
             control_level = excluded.control_level, lot_number = excluded.lot_number, unit = excluded.unit,
             target_mean = excluded.target_mean, sd = excluded.sd,
             updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [
            qc.id,
            qc.testName,
            qc.parameterName,
            qc.controlLevel,
            qc.lotNumber,
            qc.unit,
            qc.targetMean,
            qc.sd,
            qc.createdAt,
            qc.updatedAt,
            qc.deletedAt,
          ],
        );
        appliedCount += 1;
      }

      for (const qe of bundle.qcEntries ?? []) {
        const existing = this.store.queryOne<{ updated_at: string }>(
          'SELECT updated_at FROM qc_entries WHERE id = ?',
          [qe.id],
        );
        if (existing && String(existing.updated_at) >= qe.updatedAt) continue;
        this.store.run(
          `INSERT INTO qc_entries (id, control_id, measured_value, z_score, status, run_date, note, created_at, updated_at, deleted_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
           ON CONFLICT(id) DO UPDATE SET
             control_id = excluded.control_id, measured_value = excluded.measured_value,
             z_score = excluded.z_score, status = excluded.status, run_date = excluded.run_date,
             note = excluded.note, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
          [
            qe.id,
            qe.controlId,
            qe.measuredValue,
            qe.zScore,
            qe.status,
            qe.runDate,
            qe.note,
            qe.createdAt,
            qe.updatedAt,
            qe.deletedAt,
          ],
        );
        appliedCount += 1;
      }

      if (bundle.recentHistory) {
        appliedCount += mergeRecentHistoryMap(this.store, bundle.recentHistory);
      }
    });

    return { appliedCount };
  }

  /**
   * Merges admin-approved tests from Firestore globalTestCatalogue into local SQLite.
   * Existing labs keep their own custom MRP/partnerPrice while receiving updated structure/ranges.
   */
  applyGlobalCatalogueTests(tests: SyncTestGroupBundle[]): { appliedCount: number } {
    let appliedCount = 0;
    this.store.transaction(() => {
      const now = new Date().toISOString();
      for (const grp of tests ?? []) {
        if (this.upsertSyncedTestGroup(grp, true)) {
          appliedCount += 1;
          if (grp.category?.trim()) {
            const cat = this.store.queryOne<{ id: string }>(
              'SELECT id FROM test_categories WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL',
              [grp.category.trim()],
            );
            if (!cat) {
              this.store.run(
                'INSERT INTO test_categories (id, name, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, 0)',
                [randomUUID(), grp.category.trim(), now, now],
              );
            }
          }
        }
      }
    });
    return { appliedCount };
  }

  private upsertSyncedTestGroup(grp: SyncTestGroupBundle, preserveLocalPricing: boolean): boolean {
    const byId = this.store.queryOne<{ id: string; updated_at: string; mrp: number; partner_price: number }>(
      'SELECT id, updated_at, mrp, partner_price FROM test_groups WHERE id = ?',
      [grp.id],
    );
    const byCode = !byId
      ? this.store.queryOne<{ id: string; updated_at: string; mrp: number; partner_price: number }>(
          'SELECT id, updated_at, mrp, partner_price FROM test_groups WHERE LOWER(code) = LOWER(?)',
          [grp.code],
        )
      : null;
    const existing = byId ?? byCode;
    if (existing && String(existing.updated_at) >= grp.updatedAt) {
      return false;
    }

    const targetGroupId = existing && preserveLocalPricing ? String(existing.id) : grp.id;
    const effectiveMrp =
      preserveLocalPricing && existing && Number(existing.mrp ?? 0) > 0 ? Number(existing.mrp) : grp.mrp;
    const effectivePartnerPrice =
      preserveLocalPricing && existing && Number(existing.partner_price ?? 0) > 0
        ? Number(existing.partner_price)
        : grp.partnerPrice;

    if (!preserveLocalPricing && byCode && byCode.id !== grp.id) {
      this.store.run('UPDATE package_items SET group_id = ? WHERE group_id = ?', [targetGroupId, byCode.id]);
      this.store.run('UPDATE visit_tests SET group_id = ? WHERE group_id = ?', [targetGroupId, byCode.id]);
      this.store.run("UPDATE visit_billing_items SET ref_id = ? WHERE ref_id = ? AND item_type = 'group'", [
        targetGroupId,
        byCode.id,
      ]);
      for (const p of grp.parameters ?? []) {
        this.store.run(
          `UPDATE test_results SET parameter_id = ?
           WHERE parameter_code = ? AND visit_test_id IN (SELECT id FROM visit_tests WHERE group_id = ?)`,
          [p.id, p.code, targetGroupId],
        );
      }
      this.store.run(
        'DELETE FROM parameter_reference_ranges WHERE parameter_id IN (SELECT id FROM test_parameters WHERE group_id = ?)',
        [byCode.id],
      );
      this.store.run('DELETE FROM test_parameters WHERE group_id = ?', [byCode.id]);
      this.store.run('DELETE FROM test_groups WHERE id = ?', [byCode.id]);
    }

    this.store.run(
      `INSERT INTO test_groups (
         id, code, name, name_on_report, report_type, default_plain_text, category, mrp, partner_price,
         sample_type, default_method, default_remarks, active, created_at, updated_at, deleted_at, sync_dirty
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT(id) DO UPDATE SET
         code = excluded.code, name = excluded.name, name_on_report = excluded.name_on_report,
         report_type = excluded.report_type, default_plain_text = excluded.default_plain_text,
         category = excluded.category, mrp = excluded.mrp, partner_price = excluded.partner_price,
         sample_type = excluded.sample_type, default_method = excluded.default_method,
         default_remarks = excluded.default_remarks, active = excluded.active,
         updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, sync_dirty = 0`,
      [
        targetGroupId,
        grp.code,
        grp.name,
        grp.nameOnReport ?? '',
        grp.reportType ?? 'PARAMETERS',
        grp.defaultPlainText ?? '',
        grp.category,
        effectiveMrp,
        effectivePartnerPrice,
        grp.sampleType,
        grp.defaultMethod,
        grp.defaultRemarks ?? '',
        grp.active ? 1 : 0,
        grp.createdAt,
        grp.updatedAt,
        grp.deletedAt ?? null,
      ],
    );

    this.store.run(
      'DELETE FROM parameter_reference_ranges WHERE parameter_id IN (SELECT id FROM test_parameters WHERE group_id = ?)',
      [targetGroupId],
    );
    this.store.run('DELETE FROM test_parameters WHERE group_id = ?', [targetGroupId]);

    for (const p of grp.parameters ?? []) {
      const paramId = p.id || randomUUID();
      this.store.run(
        `INSERT INTO test_parameters (
           id, group_id, code, section_heading, name, unit, input_type, options_json,
           formula, formula_decimals, is_section_label, interpretation_html, method,
           sort_order, created_at, updated_at, deleted_at, sync_dirty
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          paramId,
          targetGroupId,
          p.code,
          p.sectionHeading,
          p.name,
          p.unit,
          p.inputType,
          JSON.stringify(p.options ?? []),
          p.formula,
          p.formulaDecimals ?? null,
          p.isSectionLabel ? 1 : 0,
          p.interpretationHtml ?? '',
          p.method,
          p.sortOrder,
          p.createdAt || grp.createdAt,
          p.updatedAt || grp.updatedAt,
          p.deletedAt ?? null,
        ],
      );
      for (const rr of p.ranges ?? []) {
        this.store.run(
          `INSERT INTO parameter_reference_ranges (
             id, parameter_id, gender, age_min_days, age_max_days, low, high, display_text,
             created_at, updated_at, deleted_at, sync_dirty
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            rr.id || randomUUID(),
            paramId,
            rr.gender,
            rr.ageMinDays,
            rr.ageMaxDays,
            rr.low ?? null,
            rr.high ?? null,
            rr.displayText,
            rr.createdAt || grp.createdAt,
            rr.updatedAt || grp.updatedAt,
            rr.deletedAt ?? null,
          ],
        );
      }
    }
    return true;
  }
}
