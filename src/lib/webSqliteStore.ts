import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import { SCHEMA_SQL, seedCatalogueInDb, seedDefaultLabSettings } from '../../electron/db/schema';

const IDB_NAME = 'report-x-web-db';
const IDB_STORE = 'sqlite_blobs';

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

async function loadSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = initSqlJs({
      locateFile: (file: string) => `/app/${file}`,
    });
  }
  return sqlJsPromise;
}

function openIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readBlob(key: string): Promise<Uint8Array | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Uint8Array ? res : res instanceof ArrayBuffer ? new Uint8Array(res) : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeBlob(key: string, bytes: Uint8Array): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * IndexedDB-backed browser SQLite store matching the exact interface consumed
 * by `LabRepository` so the full Report-X software runs directly on the web.
 */
export class WebSqliteStore {
  public db: Database;
  private readonly uid: string;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  private constructor(db: Database, uid: string) {
    this.db = db;
    this.uid = uid;
  }

  static async openForAccount(uid: string): Promise<WebSqliteStore> {
    const sqlJs = await loadSqlJs();
    const saved = await readBlob(uid);
    const db = saved && saved.byteLength > 0 ? new sqlJs.Database(saved) : new sqlJs.Database();
    const store = new WebSqliteStore(db, uid);
    db.run(SCHEMA_SQL);
    const now = new Date().toISOString();
    seedDefaultLabSettings(db, now);
    seedCatalogueInDb(
      db,
      <T>(sql: string) => store.queryAll<T>(sql),
      <T>(sql: string) => store.queryOne<T>(sql),
      now,
    );
    store.persist();
    return store;
  }

  run(sql: string, params: SqlValue[] = []): void {
    this.db.run(sql, params);
  }

  queryAll<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T[] {
    const stmt = this.db.prepare(sql, params);
    const rows: T[] = [];
    try {
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
  }

  queryOne<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  transaction<T>(fn: () => T): T {
    this.db.run('BEGIN TRANSACTION');
    try {
      const result = fn();
      this.db.run('COMMIT');
      this.persist();
      return result;
    } catch (err) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  persist(): void {
    const snapshot = this.db.export();
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      void writeBlob(this.uid, snapshot);
    }, 80);
  }

  syncSeedCatalogue(): { addedGroups: number; addedPackages: number; totalGroups: number } {
    const res = seedCatalogueInDb(
      this.db,
      <T>(sql: string) => this.queryAll<T>(sql),
      <T>(sql: string) => this.queryOne<T>(sql),
      new Date().toISOString(),
    );
    this.persist();
    return res;
  }

  createPreRestoreBackup(): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    void writeBlob(`${this.uid}::pre-restore-${stamp}`, this.db.export());
    return `indexeddb://${this.uid}/pre-restore-${stamp}`;
  }

  exportBuffer(): Uint8Array {
    return this.db.export();
  }

  close(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      void writeBlob(this.uid, this.db.export());
    } catch {
      // ignore close write errors
    }
    this.db.close();
  }
}
