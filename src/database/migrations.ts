import { SQLiteDatabase } from 'expo-sqlite';
import { TABLE_CREATION_QUERIES, INDEX_CREATION_QUERIES } from './schema';

export const LATEST_VERSION = 7;

async function ensureColumnExists(
  db: SQLiteDatabase,
  tableName: string,
  columnName: string,
  alterSql: string
): Promise<boolean> {
  try {
    const rows = await db.getAllAsync<{ name: string }>(
      `PRAGMA table_info(${tableName});`
    );
    const hasColumn = rows.some((col) => col.name === columnName);
    if (!hasColumn) {
      await db.execAsync(alterSql);
    }
    return true;
  } catch (err) {
    console.warn(`[Database] PRAGMA table_info(${tableName}) failed, trying ALTER fallback:`, err);
    try {
      await db.execAsync(alterSql);
      return true;
    } catch (alterErr) {
      const msg = alterErr instanceof Error ? alterErr.message : String(alterErr ?? '');
      if (msg.toLowerCase().includes('duplicate column name')) {
        return true;
      }
      console.warn(`[Database] Column migration for ${tableName}.${columnName} failed:`, alterErr);
      return false;
    }
  }
}

/**
 * Handles database schema creation and migration upgrades.
 *
 * Strategy:
 * - Table DDL runs first (IF NOT EXISTS).
 * - Column additions (quantity on borrowed_items, store_id on products, icon on categories) run second.
 * - Indexes are created AFTER all tables and columns are guaranteed to exist.
 * - Schema version is stamped only after all column migrations succeed.
 */
export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  // Warm up the native Android SQLite connection before using prepared statements
  await db.execAsync('SELECT 1;');

  // Read current schema version
  let currentVersion = 0;
  try {
    const versionRows = await db.getAllAsync<Record<string, number>>('PRAGMA user_version;');
    currentVersion =
      versionRows.length > 0 ? (Object.values(versionRows[0])[0] ?? 0) : 0;
  } catch (err) {
    console.warn('[Database] Could not read PRAGMA user_version, assuming 0:', err);
  }

  console.log(`[Database] Current version: ${currentVersion}, target: ${LATEST_VERSION}`);

  if (currentVersion >= LATEST_VERSION) {
    console.log('[Database] Schema is already up to date.');
    return;
  }

  console.log('[Database] Running schema setup and upgrades...');

  // ── Step 1: Create all tables (IF NOT EXISTS — idempotent) ─────────────────
  for (const query of TABLE_CREATION_QUERIES) {
    try {
      await db.execAsync(query);
    } catch (e) {
      console.error('[Database] Table creation error:', e);
    }
  }

  // ── Step 2: Drop leftover temp table from any interrupted migration ──────────
  try {
    await db.execAsync('DROP TABLE IF EXISTS categories_old;');
  } catch (e) {
    // Ignore
  }

  // ── Step 3: Ensure migrated columns exist ──────────────────────────────────
  const quantityOk = await ensureColumnExists(
    db,
    'borrowed_items',
    'quantity',
    'ALTER TABLE borrowed_items ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1;'
  );
  const storeIdOk = await ensureColumnExists(
    db,
    'products',
    'store_id',
    'ALTER TABLE products ADD COLUMN store_id TEXT;'
  );
  const iconOk = await ensureColumnExists(
    db,
    'categories',
    'icon',
    'ALTER TABLE categories ADD COLUMN icon TEXT;'
  );
  const borrowedCancelReasonOk = await ensureColumnExists(
    db,
    'borrowed_items',
    'cancellation_reason',
    'ALTER TABLE borrowed_items ADD COLUMN cancellation_reason TEXT;'
  );
  const paymentCancelReasonOk = await ensureColumnExists(
    db,
    'payments',
    'cancellation_reason',
    'ALTER TABLE payments ADD COLUMN cancellation_reason TEXT;'
  );

  // ── Step 4: Create all indexes (columns are now guaranteed to exist) ────────
  for (const query of INDEX_CREATION_QUERIES) {
    try {
      await db.execAsync(query);
    } catch (e) {
      console.warn('[Database] Index creation error (non-fatal):', e);
    }
  }

  // ── Step 5: Stamp schema version only if column migrations succeeded ────────
  if (quantityOk && storeIdOk && iconOk && borrowedCancelReasonOk && paymentCancelReasonOk) {
    try {
      await db.execAsync(`PRAGMA user_version = ${LATEST_VERSION};`);
      console.log(`[Database] Setup complete. Schema now at version ${LATEST_VERSION}.`);
    } catch (e) {
      console.warn('[Database] Could not stamp PRAGMA user_version:', e);
    }
  } else {
    console.warn('[Database] Skipping user_version stamp so failed column migrations retry next launch.');
  }
}
