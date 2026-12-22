import fs from 'node:fs';
import path from 'node:path';
import { LabRepository } from './db/repositories';
import { SqliteStore } from './db/sqliteStore';

const UID_PATTERN = /^[A-Za-z0-9_-]{6,128}$/;

export function isValidFirebaseUid(uid: string): boolean {
  return typeof uid === 'string' && UID_PATTERN.test(uid.trim());
}

/**
 * Isolates each signed-in Gmail user to its own SQLite database under
 * `<baseDataDir>/accounts/<uid>/report-x.db` and locks repository access when signed out.
 * On first v1.6 login, claims any pre-v1.6 `report-x.db` once for that first user while
 * keeping a pre-migration backup.
 */
export class AccountSessionManager {
  private activeUid: string | null = null;
  private store: SqliteStore | null = null;
  private repo: LabRepository | null = null;
  private activateQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly baseDataDir: string) {}

  getActiveUid(): string | null {
    return this.activeUid;
  }

  getRepo(): LabRepository {
    if (!this.activeUid || !this.repo) {
      throw new Error('Authentication required: sign in with Google before accessing lab data.');
    }
    return this.repo;
  }

  getStore(): SqliteStore {
    if (!this.activeUid || !this.store) {
      throw new Error('Authentication required: sign in with Google before accessing lab storage.');
    }
    return this.store;
  }

  activateSession(uid: string): Promise<{ uid: string; dbPath: string; migratedLegacy: boolean }> {
    const task = this.activateQueue.then(() => this.activateSessionInternal(uid));
    this.activateQueue = task.catch(() => undefined);
    return task;
  }

  private async activateSessionInternal(
    uid: string,
  ): Promise<{ uid: string; dbPath: string; migratedLegacy: boolean }> {
    const cleanUid = uid.trim();
    if (!isValidFirebaseUid(cleanUid)) {
      throw new Error('Invalid account identifier.');
    }

    const accountDir = path.join(this.baseDataDir, 'accounts', cleanUid);
    const accountDbPath = path.join(accountDir, 'report-x.db');
    const accountBackupDir = path.join(accountDir, 'backups');

    if (this.activeUid === cleanUid && this.store && this.repo) {
      return { uid: cleanUid, dbPath: accountDbPath, migratedLegacy: false };
    }

    this.clearSession();
    fs.mkdirSync(accountDir, { recursive: true });
    fs.mkdirSync(accountBackupDir, { recursive: true });

    let migratedLegacy = false;
    const legacyDbPath = path.join(this.baseDataDir, 'report-x.db');
    const claimMarkerPath = path.join(this.baseDataDir, '.legacy-db-claimed-uid');

    if (!fs.existsSync(accountDbPath) && fs.existsSync(legacyDbPath) && !fs.existsSync(claimMarkerPath)) {
      const legacyBackupDir = path.join(this.baseDataDir, 'backups');
      fs.mkdirSync(legacyBackupDir, { recursive: true });
      const legacySafetyBackup = path.join(legacyBackupDir, 'report-x.pre-v1.6-backup.db');
      if (!fs.existsSync(legacySafetyBackup)) {
        fs.copyFileSync(legacyDbPath, legacySafetyBackup);
      }
      fs.copyFileSync(legacyDbPath, accountDbPath);
      fs.writeFileSync(claimMarkerPath, cleanUid, 'utf8');
      migratedLegacy = true;
    }

    const store = await SqliteStore.open(accountDbPath, accountBackupDir);
    store.createDailyBackupIfNeeded();
    this.store = store;
    this.repo = new LabRepository(store);
    this.activeUid = cleanUid;

    return { uid: cleanUid, dbPath: accountDbPath, migratedLegacy };
  }

  clearSession(): void {
    if (this.store) {
      try {
        this.store.persist();
      } catch {
        // ignore persist failure on close
      }
      try {
        this.store.close();
      } catch {
        // ignore close failure
      }
    }
    this.store = null;
    this.repo = null;
    this.activeUid = null;
  }
}
