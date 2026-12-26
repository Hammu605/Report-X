import type { SqlValue } from 'sql.js';
import { evaluateDerivedParameters, evaluateResultFlag } from '../../../src/shared/calculations';
import type { AuditLogEntry, BookingRow, SignRequestRow, VisitDetail } from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';
import type { PatientsVisitsRepo } from './patientsVisitsRepo';
import type { SettingsRepo } from './settingsRepo';
import { mapVisitsToListRows, recalculateVisitTotals, recordRecentHistory, toLocalIso, writeAuditLog, type SaveVisitResultInput } from './shared';

/** Manages sample collection queue, result entry, report approvals, and audit trail. */
export class WorkflowRepo {
  constructor(
    private readonly store: SqliteStore,
    private readonly settingsRepo: SettingsRepo,
    private readonly patientsVisitsRepo: PatientsVisitsRepo,
  ) {}

  listSampleQueue(filter?: 'pending' | 'collected' | 'home' | 'all') {
    const clauses = ['vt.deleted_at IS NULL', 'v.deleted_at IS NULL'];
    if (filter === 'pending') clauses.push('vt.sample_collected = 0');
    if (filter === 'collected') clauses.push('vt.sample_collected = 1');
    if (filter === 'home') clauses.push('v.is_home_collection = 1');

    return this.store
      .queryAll<Record<string, unknown>>(
        `SELECT vt.id as visitTestId, vt.visit_id as visitId, vt.group_code as groupCode, vt.group_name as groupName,
                vt.sample_type as sampleType, vt.sample_collected as sampleCollected, vt.sample_collected_at as sampleCollectedAt,
                vt.collected_by as collectedBy,
                v.snap_uid as uid, v.snap_title as title, v.snap_full_name as fullName,
                v.snap_age as age, v.snap_age_unit as ageUnit, v.snap_gender as gender, v.invoice_no as invoiceNo, v.visit_date as visitDate,
                v.is_home_collection as isHomeCollection, v.collection_slot as collectionSlot, v.collection_address as collectionAddress
         FROM visit_tests vt
         JOIN visits v ON v.id = vt.visit_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY vt.sample_collected ASC, v.visit_date DESC LIMIT 300`,
      )
      .map((r) => ({
        visitTestId: String(r.visitTestId),
        visitId: String(r.visitId),
        groupCode: String(r.groupCode),
        groupName: String(r.groupName),
        sampleType: String(r.sampleType ?? ''),
        sampleCollected: Number(r.sampleCollected ?? 0) === 1,
        sampleCollectedAt: r.sampleCollectedAt ? String(r.sampleCollectedAt) : null,
        collectedBy: String(r.collectedBy ?? ''),
        isHomeCollection: Number(r.isHomeCollection ?? 0) === 1,
        collectionSlot: String(r.collectionSlot ?? ''),
        collectionAddress: String(r.collectionAddress ?? ''),
        uid: String(r.uid),
        patientName: `${r.title ? `${r.title} ` : ''}${r.fullName}`.trim(),
        ageGender: `${r.age} ${r.ageUnit} / ${r.gender}`,
        invoiceNo: String(r.invoiceNo),
        visitDate: String(r.visitDate),
      }));
  }

  markSamplesCollected(visitTestIds: string[], collectedAt?: string, collectedBy?: string): void {
    const now = new Date().toISOString();
    const sampleCollectedAt = collectedAt?.trim() || toLocalIso();
    const collector = collectedBy?.trim() || null;
    this.store.transaction(() => {
      for (const id of visitTestIds) {
        this.store.run(
          'UPDATE visit_tests SET sample_collected = 1, sample_collected_at = ?, collected_by = COALESCE(?, collected_by), updated_at = ?, sync_dirty = 1 WHERE id = ?',
          [sampleCollectedAt, collector, now, id],
        );
      }
      if (visitTestIds.length > 0) {
        const placeholders = visitTestIds.map(() => '?').join(', ');
        this.store.run(
          `UPDATE visits SET updated_at = ?, sync_dirty = 1 WHERE id IN (SELECT DISTINCT visit_id FROM visit_tests WHERE id IN (${placeholders}))`,
          [now, ...visitTestIds],
        );
        if (collector) {
          recordRecentHistory(this.store, 'collected_by', collector);
        }
        writeAuditLog(
          this.store,
          'sample',
          visitTestIds[0],
          'SAMPLE_COLLECTED',
          `Collected ${visitTestIds.length} sample(s)${collector ? ` by ${collector}` : ''}`,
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
    return mapVisitsToListRows(this.store, visits);
  }

  saveVisitResults(visitId: string, updates: SaveVisitResultInput[], markAllComplete: boolean, reportedAt?: string): VisitDetail {
    return this.store.transaction(() => {
      const now = new Date().toISOString();
      const customReportedAt = reportedAt?.trim() || '';
      const effectiveReportedAt = customReportedAt || toLocalIso();
      for (const upd of updates) {
        const vt = this.store.queryOne<Record<string, unknown>>(
          'SELECT * FROM visit_tests WHERE id = ? AND visit_id = ? AND deleted_at IS NULL',
          [upd.visitTestId, visitId],
        );
        if (!vt) continue;
        if (Number(vt.approved ?? 0) === 1) {
          throw new Error(
            `Test "${String(vt.group_name ?? upd.visitTestId)}" is signed/approved and locked. Unapprove before editing.`,
          );
        }

        const existingResults = this.store.queryAll<Record<string, unknown>>(
          'SELECT * FROM test_results WHERE visit_test_id = ? AND deleted_at IS NULL ORDER BY sort_order ASC',
          [upd.visitTestId],
        );

        const valueById = new Map<string, { value: string; note: string; unit?: string; refDisplay?: string }>();
        for (const r of existingResults) {
          valueById.set(String(r.id), { value: String(r.value ?? ''), note: String(r.note ?? '') });
        }
        for (const entry of upd.results) {
          const prev = valueById.get(entry.resultId);
          valueById.set(entry.resultId, {
            value: entry.value,
            note: entry.note ?? prev?.note ?? '',
            unit: entry.unit,
            refDisplay: entry.refDisplay,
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

          const nextUnit = manual?.unit !== undefined ? manual.unit.trim() : String(r.unit ?? '');
          const nextRefDisplay =
            manual?.refDisplay !== undefined ? manual.refDisplay.trim() : String(r.ref_display ?? '');
          let refLow = r.ref_low === null || r.ref_low === undefined ? null : Number(r.ref_low);
          let refHigh = r.ref_high === null || r.ref_high === undefined ? null : Number(r.ref_high);
          if (manual?.refDisplay !== undefined) {
            const matchRange = nextRefDisplay.match(/^\s*(-?\d+(?:\.\d+)?)\s*[-–to]+\s*(-?\d+(?:\.\d+)?)\s*$/i);
            if (matchRange) {
              refLow = Number(matchRange[1]);
              refHigh = Number(matchRange[2]);
            }
          }

          const flag = evaluateResultFlag(finalValue, {
            low: refLow === null ? undefined : refLow,
            high: refHigh === null ? undefined : refHigh,
          });
          this.store.run(
            'UPDATE test_results SET value = ?, flag = ?, note = ?, unit = ?, ref_display = ?, ref_low = ?, ref_high = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
            [finalValue, flag, manual?.note ?? '', nextUnit, nextRefDisplay, refLow, refHigh, now, id],
          );
        }

        const isPlainText = String(vt.report_type ?? 'PARAMETERS') === 'PLAIN_TEXT';
        const existingPlainText = String(vt.plain_text_content ?? '');
        const nextPlainText = upd.plainTextContent !== undefined ? upd.plainTextContent : existingPlainText;
        const plainTextEdited =
          upd.plainTextContent !== undefined &&
          upd.plainTextContent !== existingPlainText &&
          nextPlainText.trim().length > 0;
        const wasCompleted = String(vt.status ?? 'pending') === 'completed';
        const nextStatus =
          markAllComplete ||
          upd.status === 'completed' ||
          (isPlainText ? (wasCompleted && nextPlainText.trim().length > 0) || plainTextEdited : allFilled)
            ? 'completed'
            : 'pending';
        const finalRemarks = upd.remarks ?? String(vt.remarks ?? '');
        if (finalRemarks.trim()) {
          recordRecentHistory(this.store, 'remarks', finalRemarks);
        }
        this.store.run(
          'UPDATE visit_tests SET status = ?, remarks = ?, plain_text_content = ?, completed_at = ?, updated_at = ?, sync_dirty = 1 WHERE id = ?',
          [
            nextStatus,
            finalRemarks,
            nextPlainText,
            nextStatus === 'completed' ? effectiveReportedAt : null,
            now,
            upd.visitTestId,
          ],
        );
      }

      if (markAllComplete) {
        this.store.run(
          customReportedAt
            ? "UPDATE visit_tests SET status = 'completed', completed_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL AND approved = 0"
            : "UPDATE visit_tests SET status = 'completed', completed_at = COALESCE(completed_at, ?), updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL AND approved = 0",
          [effectiveReportedAt, now, visitId],
        );
      }
      if (customReportedAt) {
        this.store.run(
          "UPDATE visit_tests SET completed_at = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND deleted_at IS NULL AND status = 'completed'",
          [customReportedAt, now, visitId],
        );
      }

      recalculateVisitTotals(this.store, visitId);
      writeAuditLog(
        this.store,
        'visit',
        visitId,
        'RESULTS_SAVED',
        markAllComplete ? 'Saved results & marked complete' : `Saved ${updates.length} test group(s)`,
      );
      return this.patientsVisitsRepo.getPatientDetail(visitId);
    });
  }

  approveVisitTests(visitId: string, visitTestIds?: string[], approverName?: string): VisitDetail {
    return this.store.transaction(() => {
      const settings = this.settingsRepo.getSettings();
      const approver = approverName?.trim() || settings.doctorName.trim() || 'Admin';
      const now = new Date().toISOString();

      if (visitTestIds !== undefined) {
        if (visitTestIds.length === 0) {
          return this.patientsVisitsRepo.getPatientDetail(visitId);
        }
        for (const id of visitTestIds) {
          this.store.run(
            "UPDATE visit_tests SET approved = 1, approved_at = ?, approved_by = ?, updated_at = ?, sync_dirty = 1 WHERE id = ? AND visit_id = ? AND status = 'completed' AND deleted_at IS NULL",
            [now, approver, now, id, visitId],
          );
        }
      } else {
        this.store.run(
          "UPDATE visit_tests SET approved = 1, approved_at = ?, approved_by = ?, updated_at = ?, sync_dirty = 1 WHERE visit_id = ? AND status = 'completed' AND approved = 0 AND deleted_at IS NULL",
          [now, approver, now, visitId],
        );
      }

      this.store.run('UPDATE visits SET updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, visitId]);
      writeAuditLog(this.store, 'visit', visitId, 'REPORT_APPROVED', `Approved report(s) by ${approver}`, approver);
      return this.patientsVisitsRepo.getPatientDetail(visitId);
    });
  }

  unapproveVisitTest(visitId: string, visitTestId: string): VisitDetail {
    return this.store.transaction(() => {
      const now = new Date().toISOString();
      this.store.run(
        "UPDATE visit_tests SET approved = 0, approved_at = NULL, approved_by = '', updated_at = ?, sync_dirty = 1 WHERE id = ? AND visit_id = ? AND deleted_at IS NULL",
        [now, visitTestId, visitId],
      );
      this.store.run('UPDATE visits SET updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, visitId]);
      writeAuditLog(this.store, 'visit', visitId, 'REPORT_UNAPPROVED', `Unlocked test ${visitTestId} for editing`);
      return this.patientsVisitsRepo.getPatientDetail(visitId);
    });
  }

  updateVisitTestPageBreak(visitId: string, visitTestId: string, startOnNewPage: boolean): VisitDetail {
    const now = new Date().toISOString();
    this.store.run(
      'UPDATE visit_tests SET start_on_new_page = ?, updated_at = ?, sync_dirty = 1 WHERE id = ? AND visit_id = ? AND deleted_at IS NULL',
      [startOnNewPage ? 1 : 0, now, visitTestId, visitId],
    );
    this.store.run('UPDATE visits SET updated_at = ?, sync_dirty = 1 WHERE id = ?', [now, visitId]);
    this.store.persist();
    return this.patientsVisitsRepo.getPatientDetail(visitId);
  }

  listSignRequests(filter: 'pending' | 'signed' | 'all' = 'pending'): SignRequestRow[] {
    const clauses = ["vt.deleted_at IS NULL", "v.deleted_at IS NULL", "vt.status = 'completed'"];
    if (filter === 'pending') clauses.push('vt.approved = 0');
    if (filter === 'signed') clauses.push('vt.approved = 1');

    return this.store
      .queryAll<Record<string, unknown>>(
        `SELECT vt.id as visitTestId, vt.visit_id as visitId, vt.group_code as groupCode, vt.group_name as groupName,
                vt.completed_at as completedAt, vt.approved, vt.approved_at as approvedAt, vt.approved_by as approvedBy,
                v.snap_uid as uid, v.invoice_no as invoiceNo, v.snap_title as title, v.snap_full_name as fullName,
                v.snap_age as age, v.snap_age_unit as ageUnit, v.snap_gender as gender, v.doctor_name as doctorName
         FROM visit_tests vt
         JOIN visits v ON v.id = vt.visit_id
         WHERE ${clauses.join(' AND ')}
         ORDER BY vt.approved ASC, COALESCE(vt.completed_at, v.visit_date) DESC LIMIT 300`,
      )
      .map((r) => ({
        visitTestId: String(r.visitTestId),
        visitId: String(r.visitId),
        uid: String(r.uid),
        invoiceNo: String(r.invoiceNo),
        patientName: `${r.title ? `${r.title} ` : ''}${r.fullName}`.trim(),
        ageGender: `${r.age} ${r.ageUnit} / ${r.gender}`,
        groupCode: String(r.groupCode),
        groupName: String(r.groupName),
        doctorName: String(r.doctorName ?? ''),
        completedAt: r.completedAt ? String(r.completedAt) : null,
        approved: Number(r.approved ?? 0) === 1,
        approvedAt: r.approvedAt ? String(r.approvedAt) : null,
        approvedBy: String(r.approvedBy ?? ''),
      }));
  }

  listBookings(filter: 'scheduled' | 'collected' | 'completed' | 'all' = 'scheduled'): BookingRow[] {
    const clauses = ['v.deleted_at IS NULL', 'v.is_home_collection = 1'];
    const visits = this.store.queryAll<Record<string, unknown>>(
      `SELECT * FROM visits v WHERE ${clauses.join(' AND ')} ORDER BY v.visit_date DESC LIMIT 300`,
    );
    const mapped: BookingRow[] = visits.map((v) => {
      const tests = this.store.queryAll<{ group_name: string; sample_collected: number; status: string }>(
        'SELECT group_name, sample_collected, status FROM visit_tests WHERE visit_id = ? AND deleted_at IS NULL',
        [String(v.id)],
      );
      const pendingSamples = tests.filter((t) => Number(t.sample_collected ?? 0) === 0).length;
      const allCompleted = tests.length > 0 && tests.every((t) => t.status === 'completed');
      const status: BookingRow['status'] =
        tests.length === 0
          ? 'scheduled'
          : allCompleted
            ? 'completed'
            : pendingSamples === 0
              ? 'collected'
              : 'scheduled';
      return {
        visitId: String(v.id),
        uid: String(v.snap_uid),
        invoiceNo: String(v.invoice_no),
        patientName: `${v.snap_title ? `${v.snap_title} ` : ''}${v.snap_full_name}`.trim(),
        ageGender: `${v.snap_age} ${v.snap_age_unit} / ${v.snap_gender}`,
        mobile: String(v.snap_mobile ?? ''),
        visitDate: String(v.visit_date),
        collectionSlot: String(v.collection_slot ?? ''),
        collectionAddress: String(v.collection_address ?? ''),
        testSummary: tests.map((t) => t.group_name).join(', '),
        pendingSamples,
        totalTests: tests.length,
        status,
      };
    });
    if (filter === 'all') return mapped;
    return mapped.filter((b) => b.status === filter);
  }

  listAuditLogs(filters?: { entityId?: string; limit?: number }): AuditLogEntry[] {
    const limit = Math.max(1, Math.min(500, filters?.limit ?? 150));
    const clauses: string[] = [];
    const params: SqlValue[] = [];
    if (filters?.entityId) {
      clauses.push('entity_id = ?');
      params.push(filters.entityId);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(limit);
    return this.store
      .queryAll<Record<string, unknown>>(
        `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ?`,
        params,
      )
      .map((r) => ({
        id: String(r.id),
        entityType: String(r.entity_type),
        entityId: String(r.entity_id),
        action: String(r.action),
        summary: String(r.summary ?? ''),
        actor: String(r.actor ?? 'Admin'),
        createdAt: String(r.created_at),
      }));
  }
}
