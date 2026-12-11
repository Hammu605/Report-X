import { randomUUID } from 'node:crypto';
import type { SqlValue } from 'sql.js';
import { evaluateWestgardFlag } from '../../../src/shared/calculations';
import type {
  AnalyticsSummary,
  DashboardStats,
  QcControl,
  QcEntry,
  RefererCommissionRow,
} from '../../../src/shared/types';
import type { SqliteStore } from '../sqliteStore';
import type { CatalogueRepo } from './catalogueRepo';
import { BACKUP_TABLES, computeRangeCutoff, toLocalDateStr, writeAuditLog, type JsonBackupBundle } from './shared';

/** Manages internal Quality Control logs, dashboard/analytics summaries, and JSON backups. */
export class QcAnalyticsBackupRepo {
  constructor(
    private readonly store: SqliteStore,
    private readonly catalogueRepo: CatalogueRepo,
  ) {}

  listQcControls(): QcControl[] {
    return this.store
      .queryAll<Record<string, unknown>>(
        'SELECT * FROM qc_controls WHERE deleted_at IS NULL ORDER BY test_name ASC, parameter_name ASC',
      )
      .map((r) => ({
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
      }));
  }

  upsertQcControl(input: {
    id?: string;
    testName: string;
    parameterName: string;
    controlLevel?: string;
    lotNumber?: string;
    unit?: string;
    targetMean: number;
    sd: number;
  }): QcControl {
    return this.store.transaction(() => {
      const id = input.id || randomUUID();
      const now = new Date().toISOString();
      const controlLevel = input.controlLevel ?? 'Normal';
      const testName = input.testName.trim();
      const parameterName = input.parameterName.trim();
      const lotNumber = input.lotNumber ?? '';
      const unit = input.unit ?? '';
      const targetMean = Number(input.targetMean);
      const sd = Number(input.sd);

      const existing = this.store.queryOne<Record<string, unknown>>(
        'SELECT created_at FROM qc_controls WHERE id = ?',
        [id],
      );
      if (existing) {
        this.store.run(
          `UPDATE qc_controls SET test_name = ?, parameter_name = ?, control_level = ?, lot_number = ?, unit = ?, target_mean = ?, sd = ?, updated_at = ?, deleted_at = NULL, sync_dirty = 1 WHERE id = ?`,
          [testName, parameterName, controlLevel, lotNumber, unit, targetMean, sd, now, id],
        );
      } else {
        this.store.run(
          `INSERT INTO qc_controls (id, test_name, parameter_name, control_level, lot_number, unit, target_mean, sd, created_at, updated_at, sync_dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [id, testName, parameterName, controlLevel, lotNumber, unit, targetMean, sd, now, now],
        );
      }
      writeAuditLog(this.store, 'qc', id, 'QC_CONTROL_SAVED', `Saved QC control ${testName} / ${parameterName} (${controlLevel})`);
      return {
        id,
        testName,
        parameterName,
        controlLevel,
        lotNumber,
        unit,
        targetMean,
        sd,
        createdAt: existing ? String(existing.created_at) : now,
        updatedAt: now,
      };
    });
  }

  recordQcEntry(input: {
    controlId: string;
    measuredValue: number;
    runDate?: string;
    note?: string;
  }): QcEntry {
    return this.store.transaction(() => {
      const control = this.store.queryOne<Record<string, unknown>>(
        'SELECT * FROM qc_controls WHERE id = ? AND deleted_at IS NULL',
        [input.controlId],
      );
      if (!control) throw new Error('QC control not found');

      const mean = Number(control.target_mean ?? 0);
      const sd = Number(control.sd ?? 1);
      const measured = Number(input.measuredValue);
      const zScore = sd > 0 ? Math.round(((measured - mean) / sd) * 100) / 100 : 0;
      const status = evaluateWestgardFlag(measured, mean, sd);

      const id = randomUUID();
      const now = new Date().toISOString();
      const runDate = input.runDate || now;
      const note = input.note ?? '';

      this.store.run(
        `INSERT INTO qc_entries (id, control_id, measured_value, z_score, status, run_date, note, created_at, updated_at, sync_dirty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [id, input.controlId, measured, zScore, status, runDate, note, now, now],
      );
      writeAuditLog(
        this.store,
        'qc',
        input.controlId,
        'QC_ENTRY_RECORDED',
        `QC ${String(control.test_name)} ${String(control.parameter_name)}: ${measured} (z=${zScore}, ${status})`,
      );

      return {
        id,
        controlId: input.controlId,
        measuredValue: measured,
        zScore,
        status,
        runDate,
        note,
        createdAt: now,
      };
    });
  }

  listQcEntries(controlId?: string): QcEntry[] {
    const sql = controlId
      ? 'SELECT * FROM qc_entries WHERE control_id = ? AND deleted_at IS NULL ORDER BY run_date ASC, created_at ASC'
      : 'SELECT * FROM qc_entries WHERE deleted_at IS NULL ORDER BY run_date ASC, created_at ASC';
    const params = controlId ? [controlId] : [];
    return this.store.queryAll<Record<string, unknown>>(sql, params).map((r) => ({
      id: String(r.id),
      controlId: String(r.control_id),
      measuredValue: Number(r.measured_value ?? 0),
      zScore: Number(r.z_score ?? 0),
      status: String(r.status ?? 'in_control') as QcEntry['status'],
      runDate: String(r.run_date),
      note: String(r.note ?? ''),
      createdAt: String(r.created_at),
    }));
  }

  getRefererCommissionReport(range: '7d' | '30d' | 'all'): RefererCommissionRow[] {
    const since = computeRangeCutoff(range);
    const referers = this.catalogueRepo.listReferers();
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
    const cutoff = range === 'today' ? todayStr : computeRangeCutoff(range)!;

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
    const signaturePending =
      this.store.queryOne<{ cnt: number }>(
        "SELECT COUNT(DISTINCT v.id) as cnt FROM visits v JOIN visit_tests vt ON vt.visit_id = v.id WHERE v.deleted_at IS NULL AND vt.deleted_at IS NULL AND vt.status = 'completed' AND vt.approved = 0",
      )?.cnt ?? 0;
    const invoicesUnpaid =
      this.store.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) as cnt FROM visits WHERE deleted_at IS NULL AND (total - paid_amount) > 0.01',
      )?.cnt ?? 0;

    const trendMap = new Map<string, { registrations: number; completed: number }>();
    if (range === 'today') {
      for (let h = 8; h <= 20; h++) {
        trendMap.set(`${String(h).padStart(2, '0')}:00`, { registrations: 0, completed: 0 });
      }
    } else {
      const days = range === '7d' ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        trendMap.set(toLocalDateStr(new Date(Date.now() - i * 86400000)), { registrations: 0, completed: 0 });
      }
    }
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
        `SELECT vt.group_code as code, vt.group_name as name, COUNT(*) as cnt
         FROM visit_tests vt JOIN visits v ON v.id = vt.visit_id
         WHERE vt.deleted_at IS NULL AND v.deleted_at IS NULL
         GROUP BY vt.group_code, vt.group_name ORDER BY cnt DESC LIMIT 6`,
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
        signaturePending,
        invoicesUnpaid,
      },
      popularTestGroups,
      referralSources,
      recentActivity,
    };
  }

  getAnalytics(range: '7d' | '30d' | 'all'): AnalyticsSummary {
    const cutoff = computeRangeCutoff(range);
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
        `SELECT p.mode, SUM(CASE WHEN p.is_refund = 1 THEN -p.amount ELSE p.amount END) as amt
         FROM payments p JOIN visits v ON v.id = p.visit_id
         WHERE p.deleted_at IS NULL AND v.deleted_at IS NULL ${cutoff ? 'AND substr(p.paid_at, 1, 10) >= ?' : ''}
         GROUP BY p.mode`,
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
      // Normalize pre-v1.3 JSON backups missing explicit watermark_mode
      this.store.run(
        `UPDATE settings SET
          watermark_mode = CASE WHEN watermark_enabled = 1 AND watermark_data_url != '' THEN 'image' ELSE 'off' END,
          watermark_enabled = CASE WHEN watermark_enabled = 1 AND watermark_data_url != '' THEN 1 ELSE 0 END
         WHERE watermark_mode = 'off' AND watermark_enabled = 1`,
      );
    });
  }
}
