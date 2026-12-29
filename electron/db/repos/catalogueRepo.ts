import { randomUUID } from 'node:crypto';
import { isRefererRecoveryExpired } from '../../../src/shared/partnerPricing';
import type {
  ParameterReferenceRange,
  Referer,
  TestGroup,
  TestPackage,
  TestParameter,
} from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';
import {
  mapRangeRows,
  writeAuditLog,
  type UpsertPackageInput,
  type UpsertRefererInput,
  type UpsertTestGroupInput,
} from './shared';

/** Manages test categories, test groups/parameters/ranges, health packages, and referers. */
export class CatalogueRepo {
  constructor(private readonly store: SqliteStore) {}

  listTestCategories(): Array<{ id: string; name: string; sortOrder: number }> {
    return this.store
      .queryAll<Record<string, unknown>>(
        'SELECT * FROM test_categories WHERE deleted_at IS NULL ORDER BY sort_order ASC, name ASC',
      )
      .map((r) => ({
        id: String(r.id),
        name: String(r.name),
        sortOrder: Number(r.sort_order ?? 0),
      }));
  }

  upsertTestCategory(name: string): { id: string; name: string; sortOrder: number } {
    const clean = name.trim();
    if (!clean) throw new Error('Category name is required');
    return this.store.transaction(() => {
      const existing = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM test_categories WHERE LOWER(name) = LOWER(?) AND deleted_at IS NULL',
        [clean],
      );
      if (existing) {
        return { id: String(existing.id), name: String(existing.name), sortOrder: Number(existing.sort_order ?? 0) };
      }
      const countRow = this.store.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM test_categories WHERE deleted_at IS NULL',
      );
      const id = randomUUID();
      const sortOrder = Number(countRow?.cnt ?? 0);
      const now = new Date().toISOString();
      this.store.run(
        'INSERT INTO test_categories (id, name, sort_order, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, ?, 1)',
        [id, clean, sortOrder, now, now],
      );
      return { id, name: clean, sortOrder };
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
        const ranges: ParameterReferenceRange[] = mapRangeRows(rangeRows);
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
          formulaDecimals: p.formula_decimals === null || p.formula_decimals === undefined ? null : Number(p.formula_decimals),
          isSectionLabel: Number(p.is_section_label ?? 0) === 1,
          interpretationHtml: String(p.interpretation_html ?? ''),
          method: String(p.method ?? ''),
          sortOrder: Number(p.sort_order ?? 0),
          ranges,
        };
      });
      return {
        id: String(g.id),
        code: String(g.code),
        name: String(g.name),
        nameOnReport: String(g.name_on_report ?? ''),
        reportType: (String(g.report_type ?? 'PARAMETERS') as TestGroup['reportType']),
        defaultPlainText: String(g.default_plain_text ?? ''),
        category: String(g.category ?? ''),
        mrp: Number(g.mrp ?? 0),
        partnerPrice: Number(g.partner_price ?? 0),
        sampleType: String(g.sample_type ?? ''),
        defaultMethod: String(g.default_method ?? ''),
        defaultRemarks: String(g.default_remarks ?? ''),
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
          `UPDATE test_groups SET code = ?, name = ?, name_on_report = ?, report_type = ?, default_plain_text = ?, category = ?, mrp = ?, partner_price = ?,
           sample_type = ?, default_method = ?, default_remarks = ?, active = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
          [
            input.code.trim(),
            input.name.trim(),
            (input.nameOnReport ?? '').trim(),
            input.reportType ?? 'PARAMETERS',
            input.defaultPlainText ?? '',
            input.category.trim(),
            input.mrp,
            input.partnerPrice,
            input.sampleType.trim(),
            input.defaultMethod.trim(),
            (input.defaultRemarks ?? '').trim(),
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
            id, code, name, name_on_report, report_type, default_plain_text, category, mrp, partner_price, sample_type, default_method, default_remarks, active, created_at, updated_at, sync_dirty
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [
            groupId,
            input.code.trim(),
            input.name.trim(),
            (input.nameOnReport ?? '').trim(),
            input.reportType ?? 'PARAMETERS',
            input.defaultPlainText ?? '',
            input.category.trim(),
            input.mrp,
            input.partnerPrice,
            input.sampleType.trim(),
            input.defaultMethod.trim(),
            (input.defaultRemarks ?? '').trim(),
            input.active === false ? 0 : 1,
            now,
            now,
          ],
        );
      }
      if (input.category.trim()) {
        const catExists = this.store.queryOne<{ id: string }>(
          'SELECT id FROM test_categories WHERE lower(name) = lower(?) AND deleted_at IS NULL',
          [input.category.trim()],
        );
        if (!catExists) {
          this.store.run(
            'INSERT INTO test_categories (id, name, created_at, updated_at, sync_dirty) VALUES (?, ?, ?, ?, 1)',
            [randomUUID(), input.category.trim(), now, now],
          );
        }
      }

      input.parameters.forEach((p, idx) => {
        const paramId = p.id || randomUUID();
        const existingParam = this.store.queryOne<{ id: string }>('SELECT id FROM test_parameters WHERE id = ?', [paramId]);
        if (existingParam) {
          this.store.run(
            `UPDATE test_parameters SET code = ?, section_heading = ?, name = ?, unit = ?, input_type = ?,
             options_json = ?, formula = ?, formula_decimals = ?, is_section_label = ?, interpretation_html = ?,
             method = ?, sort_order = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
            [
              p.code.trim(),
              p.sectionHeading.trim(),
              p.name.trim(),
              p.unit.trim(),
              p.inputType,
              JSON.stringify(p.options ?? []),
              p.formula.trim(),
              p.formulaDecimals ?? null,
              p.isSectionLabel ? 1 : 0,
              p.interpretationHtml ?? '',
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
              formula, formula_decimals, is_section_label, interpretation_html, method, sort_order, created_at, updated_at, sync_dirty
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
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
              p.formulaDecimals ?? null,
              p.isSectionLabel ? 1 : 0,
              p.interpretationHtml ?? '',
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

  bulkUpdateTestGroups(
    updates: Array<{ id: string; name: string; nameOnReport?: string; mrp: number; partnerPrice: number; active: boolean }>,
  ): number {
    if (!updates || updates.length === 0) return 0;
    let updatedCount = 0;
    this.store.transaction(() => {
      const now = new Date().toISOString();
      for (const u of updates) {
        const cleanName = String(u.name ?? '').trim();
        if (!cleanName) {
          throw new Error('Test Name cannot be empty in Bulk Edit.');
        }
        const mrp = Number(u.mrp);
        const partnerPrice = Number(u.partnerPrice);
        if (!Number.isFinite(mrp) || mrp < 0 || !Number.isFinite(partnerPrice) || partnerPrice < 0) {
          throw new Error(`Invalid negative or non-numeric rate for "${cleanName}".`);
        }
        const existing = this.store.queryOne<{ id: string }>(
          'SELECT id FROM test_groups WHERE id = ? AND deleted_at IS NULL',
          [u.id],
        );
        if (!existing) continue;
        this.store.run(
          `UPDATE test_groups SET name = ?, name_on_report = ?, mrp = ?, partner_price = ?, active = ?, updated_at = ?, sync_dirty = 1
           WHERE id = ? AND deleted_at IS NULL`,
          [
            cleanName,
            String(u.nameOnReport ?? '').trim(),
            mrp,
            partnerPrice,
            u.active ? 1 : 0,
            now,
            u.id,
          ],
        );
        updatedCount += 1;
      }
      if (updatedCount > 0) {
        writeAuditLog(
          this.store,
          'catalogue',
          'bulk',
          'TEST_GROUPS_BULK_UPDATED',
          `Bulk updated ${updatedCount} test group(s)`,
        );
      }
    });
    return updatedCount;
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

  private mapRefererRow(r: Record<string, unknown>): Referer {
    return {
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
    };
  }

  listReferers(): Referer[] {
    return this.store
      .queryAll<Record<string, unknown>>('SELECT * FROM referers WHERE deleted_at IS NULL ORDER BY name ASC')
      .map((r) => this.mapRefererRow(r));
  }

  listDeletedReferers(): Referer[] {
    this.purgeExpiredDeletedReferers();
    return this.store
      .queryAll<Record<string, unknown>>('SELECT * FROM referers WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC')
      .map((r) => this.mapRefererRow(r));
  }

  upsertReferer(input: UpsertRefererInput): Referer {
    const id = input.id || randomUUID();
    const now = new Date().toISOString();
    const refererType = input.refererType ?? 'Doctor';
    const email = (input.email ?? '').trim();
    const address = (input.address ?? '').trim();
    const showNameInReport = input.showNameInReport === false ? 0 : 1;
    const partnerPriceEnabled = input.partnerPriceEnabled ? 1 : 0;
    const partnerDiscountPercent = Math.min(100, Math.max(0, Number(input.partnerDiscountPercent) || 0));
    const letterheadEnabled = input.letterheadEnabled ? 1 : 0;
    const letterheadDataUrl = input.letterheadDataUrl ?? '';
    const letterheadFilesJson = input.letterheadFilesJson ?? '[]';
    const letterheadHeaderCm = Math.min(10.5, Math.max(0, Number(input.letterheadHeaderCm ?? 4.0) || 0));
    const letterheadFooterCm = Math.min(10.5, Math.max(0, Number(input.letterheadFooterCm ?? 2.5) || 0));
    const partnerBookingEnabled = input.partnerBookingEnabled ? 1 : 0;
    const partnerLoginEnabled = input.partnerLoginEnabled ? 1 : 0;

    const existing = this.store.queryOne<{ id: string }>('SELECT id FROM referers WHERE id = ?', [id]);
    if (existing) {
      this.store.run(
        `UPDATE referers SET name = ?, referer_type = ?, phone = ?, email = ?, address = ?, clinic = ?,
         commission_percent = ?, notes = ?, show_name_in_report = ?, partner_price_enabled = ?, partner_discount_percent = ?,
         letterhead_enabled = ?, letterhead_data_url = ?, letterhead_files_json = ?, letterhead_header_cm = ?, letterhead_footer_cm = ?,
         partner_booking_enabled = ?, partner_login_enabled = ?,
         updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
        [
          input.name.trim(),
          refererType,
          input.phone.trim(),
          email,
          address,
          input.clinic.trim(),
          input.commissionPercent,
          input.notes.trim(),
          showNameInReport,
          partnerPriceEnabled,
          partnerDiscountPercent,
          letterheadEnabled,
          letterheadDataUrl,
          letterheadFilesJson,
          letterheadHeaderCm,
          letterheadFooterCm,
          partnerBookingEnabled,
          partnerLoginEnabled,
          now,
          id,
        ],
      );
    } else {
      this.store.run(
        `INSERT INTO referers (
           id, name, referer_type, phone, email, address, clinic, commission_percent, notes,
           show_name_in_report, partner_price_enabled, partner_discount_percent,
           letterhead_enabled, letterhead_data_url, letterhead_files_json, letterhead_header_cm, letterhead_footer_cm,
           partner_booking_enabled, partner_login_enabled, created_at, updated_at, sync_dirty
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          id,
          input.name.trim(),
          refererType,
          input.phone.trim(),
          email,
          address,
          input.clinic.trim(),
          input.commissionPercent,
          input.notes.trim(),
          showNameInReport,
          partnerPriceEnabled,
          partnerDiscountPercent,
          letterheadEnabled,
          letterheadDataUrl,
          letterheadFilesJson,
          letterheadHeaderCm,
          letterheadFooterCm,
          partnerBookingEnabled,
          partnerLoginEnabled,
          now,
          now,
        ],
      );
    }
    this.store.persist();
    return this.listReferers().find((r) => r.id === id)!;
  }

  deleteReferer(id: string): void {
    const now = new Date().toISOString();
    this.store.run('UPDATE referers SET deleted_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, now, id]);
    writeAuditLog(this.store, 'referer', id, 'SOFT_DELETE', 'Moved referer/partner to 7-day recovery bin');
    this.store.persist();
  }

  restoreReferer(id: string): Referer {
    const now = new Date().toISOString();
    const row = this.store.queryOne<Record<string, unknown>>('SELECT * FROM referers WHERE id = ?', [id]);
    if (!row) throw new Error('Partner record no longer exists or has already expired.');
    this.store.run('UPDATE referers SET deleted_at = NULL, updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, id]);
    writeAuditLog(this.store, 'referer', id, 'RESTORE', `Restored referer ${String(row.name ?? id)} from recovery bin`);
    this.store.persist();
    const restored = this.listReferers().find((r) => r.id === id);
    if (!restored) throw new Error('Failed to restore partner');
    return restored;
  }

  purgeRefererPermanently(id: string): Referer | null {
    const row = this.store.queryOne<Record<string, unknown>>('SELECT * FROM referers WHERE id = ?', [id]);
    if (!row) return null;
    const snapshot = this.mapRefererRow(row);
    this.store.transaction(() => {
      // Preserve historical snapshot names on visits while removing foreign ID reference
      this.store.run('UPDATE visits SET referer_id = NULL WHERE referer_id = ?', [id]);
      this.store.run('DELETE FROM referers WHERE id = ?', [id]);
      writeAuditLog(this.store, 'referer', id, 'PURGE', `Permanently purged referer ${snapshot.name}`);
    });
    this.store.persist();
    return snapshot;
  }

  purgeExpiredDeletedReferers(nowMs = Date.now()): Referer[] {
    const deletedRows = this.store.queryAll<Record<string, unknown>>(
      'SELECT * FROM referers WHERE deleted_at IS NOT NULL',
    );
    const expired: Referer[] = [];
    for (const r of deletedRows) {
      const deletedAt = r.deleted_at ? String(r.deleted_at) : null;
      if (!isRefererRecoveryExpired(deletedAt, nowMs)) continue;
      const purged = this.purgeRefererPermanently(String(r.id));
      if (purged) expired.push(purged);
    }
    return expired;
  }
}
