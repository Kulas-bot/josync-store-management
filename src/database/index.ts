import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';
import { checkDatabaseIntegrity, DatabaseIntegrityReport } from './integrity';

export const DB_NAME = 'josync.db';

let rawDatabase: SQLite.SQLiteDatabase | null = null;
let safeDatabaseProxy: SQLite.SQLiteDatabase | null = null;
let isInitialized = false;
let initPromise: Promise<boolean> | null = null;
let operationQueue: Promise<unknown> = Promise.resolve();
let transactionDepth = 0;
let savepointCounter = 0;
let lastIntegrityReport: DatabaseIntegrityReport | null = null;

function enableForeignKeysSync(db: SQLite.SQLiteDatabase): void {
  try {
    db.execSync('PRAGMA foreign_keys = ON;');
  } catch (err) {
    console.warn('[Database] Failed to enable PRAGMA foreign_keys:', err);
  }
}

function openFreshDatabase(): SQLite.SQLiteDatabase {
  // useNewConnection avoids reusing a stale/released NativeDatabase cached across
  // Fast Refresh on Android, which can cause NativeDatabase.prepareAsync NullPointerException.
  const db = SQLite.openDatabaseSync(DB_NAME, { useNewConnection: true });
  enableForeignKeysSync(db);
  rawDatabase = db;
  return db;
}

function ensureRawDatabase(): SQLite.SQLiteDatabase {
  if (!rawDatabase) {
    return openFreshDatabase();
  }
  return rawDatabase;
}

function isRecoverableNativeError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return (
    message.includes('NullPointerException') ||
    message.includes('prepareAsync') ||
    message.includes('AccessClosedResourceException') ||
    message.includes('already released') ||
    message.includes('NativeDatabase')
  );
}

/**
 * Serializes all SQLite operations through a single queue to prevent concurrent
 * Dispatchers.IO prepareAsync race conditions on Android, and automatically recovers
 * with a fresh connection + sync fallback if Android throws a native NPE.
 *
 * When already inside an active runInTransaction() block, executes directly on
 * the active connection without re-enqueuing to prevent deadlocks and preserve
 * transaction atomicity.
 */
function enqueueOperation<T>(
  asyncTask: (db: SQLite.SQLiteDatabase) => Promise<T>,
  syncFallback: (db: SQLite.SQLiteDatabase) => T
): Promise<T> {
  if (transactionDepth > 0) {
    const db = ensureRawDatabase();
    return asyncTask(db);
  }

  const run = async (): Promise<T> => {
    const db = ensureRawDatabase();
    try {
      return await asyncTask(db);
    } catch (error) {
      if (!isRecoverableNativeError(error)) {
        throw error;
      }

      console.warn(
        '[Database] NativeDatabase async error detected, recovering with fresh connection:',
        error
      );
      const freshDb = openFreshDatabase();
      return syncFallback(freshDb);
    }
  };

  const next = operationQueue.then(run, run);
  // Keep the queue alive even if an individual query fails
  operationQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * Executes an async block inside an atomic SQLite transaction.
 * Supports nested calls via SQLite SAVEPOINTs and guarantees rollback on error.
 * All repository/database calls made inside `work` participate in the same transaction
 * while concurrent outside callers wait safely in the operation queue.
 */
export function runInTransaction<T>(work: () => Promise<T>): Promise<T> {
  if (transactionDepth > 0) {
    return (async () => {
      const db = ensureRawDatabase();
      const savepointName = `sp_${++savepointCounter}`;
      await db.execAsync(`SAVEPOINT ${savepointName};`);
      transactionDepth += 1;
      try {
        const result = await work();
        await db.execAsync(`RELEASE SAVEPOINT ${savepointName};`);
        return result;
      } catch (err) {
        try {
          await db.execAsync(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          await db.execAsync(`RELEASE SAVEPOINT ${savepointName};`);
        } catch (rollbackErr) {
          console.error('[Database] Savepoint rollback error:', rollbackErr);
        }
        throw err;
      } finally {
        transactionDepth -= 1;
      }
    })();
  }

  const execute = async (): Promise<T> => {
    let db = ensureRawDatabase();
    try {
      await db.execAsync('PRAGMA foreign_keys = ON;');
      await db.execAsync('BEGIN IMMEDIATE;');
    } catch (beginError) {
      if (!isRecoverableNativeError(beginError)) {
        throw beginError;
      }
      console.warn('[Database] Recovering connection before BEGIN IMMEDIATE:', beginError);
      db = openFreshDatabase();
      db.execSync('BEGIN IMMEDIATE;');
    }

    transactionDepth = 1;
    try {
      const result = await work();
      await db.execAsync('COMMIT;');
      return result;
    } catch (error) {
      try {
        await db.execAsync('ROLLBACK;');
      } catch (rollbackErr) {
        console.error('[Database] Transaction rollback error:', rollbackErr);
      }
      throw error;
    } finally {
      transactionDepth = 0;
    }
  };

  const next = operationQueue.then(execute, execute);
  operationQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getOrCreateSafeDatabase(): SQLite.SQLiteDatabase {
  ensureRawDatabase();

  if (!safeDatabaseProxy) {
    const target = {} as SQLite.SQLiteDatabase;
    safeDatabaseProxy = new Proxy(target, {
      get(_target, prop) {
        if (prop === 'execAsync') {
          return (source: string) =>
            enqueueOperation(
              (db) => db.execAsync(source),
              (db) => db.execSync(source)
            );
        }
        if (prop === 'runAsync') {
          return (source: string, ...params: unknown[]) =>
            enqueueOperation(
              (db) => (db.runAsync as (...args: unknown[]) => Promise<SQLite.SQLiteRunResult>)(source, ...params),
              (db) => (db.runSync as (...args: unknown[]) => SQLite.SQLiteRunResult)(source, ...params)
            );
        }
        if (prop === 'getFirstAsync') {
          return <T>(source: string, ...params: unknown[]) =>
            enqueueOperation(
              (db) => (db.getFirstAsync as (...args: unknown[]) => Promise<T | null>)(source, ...params),
              (db) => (db.getFirstSync as (...args: unknown[]) => T | null)(source, ...params)
            );
        }
        if (prop === 'getAllAsync') {
          return <T>(source: string, ...params: unknown[]) =>
            enqueueOperation(
              (db) => (db.getAllAsync as (...args: unknown[]) => Promise<T[]>)(source, ...params),
              (db) => (db.getAllSync as (...args: unknown[]) => T[])(source, ...params)
            );
        }

        const db = ensureRawDatabase();
        const value = Reflect.get(db, prop, db);
        return typeof value === 'function' ? value.bind(db) : value;
      },
    });
  }

  return safeDatabaseProxy;
}

/**
 * Opens connection to the local SQLite database, runs version migrations,
 * enforces PRAGMA foreign_keys = ON, and performs a non-destructive integrity check.
 * Safe to call multiple times — deduplicates concurrent initialization calls.
 */
export const initDatabase = async (): Promise<boolean> => {
  if (isInitialized && rawDatabase) {
    return true;
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      console.log('[Database] Opening SQLite database connection...');
      const db = getOrCreateSafeDatabase();

      // Run schema creation + migrations through the serialized safe database
      await runMigrations(db);

      // Ensure foreign key enforcement is active after migrations
      await db.execAsync('PRAGMA foreign_keys = ON;');

      // Non-destructive startup integrity inspection
      lastIntegrityReport = await checkDatabaseIntegrity(db);

      isInitialized = true;
      console.log('[Database] SQLite database initialized successfully.');
      return true;
    } catch (error) {
      console.error('[Database] Failed during database migrations:', error);
      if (!rawDatabase) {
        try {
          openFreshDatabase();
        } catch (e) {
          console.error('[Database] Fallback openDatabaseSync error:', e);
        }
      }
      isInitialized = true;
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
};

/**
 * Returns the latest startup or on-demand database integrity report.
 */
export const getLastIntegrityReport = (): DatabaseIntegrityReport | null => {
  return lastIntegrityReport;
};

/**
 * Runs a fresh non-destructive integrity check and updates the cached report.
 */
export const refreshIntegrityReport = async (): Promise<DatabaseIntegrityReport> => {
  const db = getOrCreateSafeDatabase();
  await db.execAsync('PRAGMA foreign_keys = ON;');
  lastIntegrityReport = await checkDatabaseIntegrity(db);
  return lastIntegrityReport;
};

/**
 * Returns the serialized, self-recovering database instance.
 * If called before initDatabase has finished, opens a fresh connection immediately.
 */
export const getDatabase = (): SQLite.SQLiteDatabase => {
  try {
    return getOrCreateSafeDatabase();
  } catch (error) {
    console.error('[Database] openDatabaseSync failed:', error);
    throw new Error('[Database] Database has not been initialized. Call initDatabase first.');
  }
};
