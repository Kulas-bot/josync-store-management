import * as SQLite from 'expo-sqlite';
import { getDatabase } from './index';

export interface ForeignKeyViolation {
  table: string;
  rowid: number;
  parent: string;
  fkid: number;
}

export interface DatabaseIntegrityReport {
  checkedAt: string;
  foreignKeysEnabled: boolean;
  integrityOk: boolean;
  integrityMessages: string[];
  foreignKeyViolations: ForeignKeyViolation[];
  legacyDecimalRecordsCount: number;
}

/**
 * Non-destructively inspects SQLite health:
 * - Whether PRAGMA foreign_keys is enabled on the active connection
 * - PRAGMA integrity_check result
 * - PRAGMA foreign_key_check violations (reported, never silently deleted or modified)
 * - Count of existing legacy decimal-valued active ledger transactions
 */
export async function checkDatabaseIntegrity(
  database?: SQLite.SQLiteDatabase
): Promise<DatabaseIntegrityReport> {
  const db = database ?? getDatabase();
  const checkedAt = new Date().toISOString();

  let foreignKeysEnabled = false;
  try {
    const fkRow = await db.getFirstAsync<Record<string, number>>('PRAGMA foreign_keys;');
    foreignKeysEnabled = fkRow ? Object.values(fkRow)[0] === 1 : false;
  } catch (err) {
    console.warn('[Database] Could not read PRAGMA foreign_keys:', err);
  }

  let integrityOk = true;
  let integrityMessages: string[] = [];
  try {
    const rows = await db.getAllAsync<Record<string, string>>('PRAGMA integrity_check;');
    integrityMessages = rows
      .map((row) => String(Object.values(row)[0] ?? ''))
      .filter(Boolean);
    integrityOk =
      integrityMessages.length === 1 &&
      integrityMessages[0].toLowerCase() === 'ok';
  } catch (err) {
    integrityOk = false;
    integrityMessages = [err instanceof Error ? err.message : String(err)];
  }

  let foreignKeyViolations: ForeignKeyViolation[] = [];
  try {
    const violations = await db.getAllAsync<ForeignKeyViolation>('PRAGMA foreign_key_check;');
    foreignKeyViolations = violations ?? [];
  } catch (err) {
    console.warn('[Database] PRAGMA foreign_key_check failed:', err);
  }

  let legacyDecimalRecordsCount = 0;
  try {
    const decimalBorrow = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM borrowed_items WHERE deleted_at IS NULL AND amount != CAST(amount AS INTEGER);`
    );
    const decimalPay = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM payments WHERE deleted_at IS NULL AND amount != CAST(amount AS INTEGER);`
    );
    legacyDecimalRecordsCount = (decimalBorrow?.count ?? 0) + (decimalPay?.count ?? 0);
  } catch (err) {
    console.warn('[Database] Could not inspect legacy decimal records:', err);
  }

  if (!integrityOk) {
    console.error('[Database] SQLite integrity_check reported issues:', integrityMessages);
  }
  if (foreignKeyViolations.length > 0) {
    console.warn(
      `[Database] Found ${foreignKeyViolations.length} existing foreign key violation(s). Records were preserved without modification.`,
      foreignKeyViolations
    );
  }

  return {
    checkedAt,
    foreignKeysEnabled,
    integrityOk,
    integrityMessages,
    foreignKeyViolations,
    legacyDecimalRecordsCount,
  };
}
