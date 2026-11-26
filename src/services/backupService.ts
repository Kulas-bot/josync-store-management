import { getDatabase, refreshIntegrityReport, runInTransaction } from '../database';
import { LATEST_VERSION } from '../database/migrations';
import {
  BorrowedItem,
  Borrower,
  Category,
  DailySale,
  Payment,
  Product,
  ShoppingList,
  ShoppingListItem,
  Store,
} from '../types/db';

export const BACKUP_FORMAT = 'josync-backup' as const;
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_APP_VERSION = '1.0.0';

export interface JoSyncBackupData {
  categories: Category[];
  stores: Store[];
  products: Product[];
  borrowers: Borrower[];
  borrowed_items: BorrowedItem[];
  payments: Payment[];
  daily_sales: DailySale[];
  shopping_lists: ShoppingList[];
  shopping_list_items: ShoppingListItem[];
}

export type BackupTableCounts = Record<keyof JoSyncBackupData, number>;

export interface JoSyncBackupPayload {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  appVersion: string;
  schemaVersion: number;
  createdAt: string;
  createdAtPH: string;
  counts: BackupTableCounts;
  data: JoSyncBackupData;
}

export type BackupValidationResult =
  | { valid: true; payload: JoSyncBackupPayload }
  | { valid: false; error: string };

const PH_OFFSET_MS = 8 * 60 * 60 * 1000;
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats an ISO timestamp or Date in Philippine Time (UTC+8) for clear display,
 * e.g. "Nov 26, 2026, 9:30 AM".
 */
export function formatPHDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) {
    return typeof value === 'string' ? value : '';
  }
  const ph = new Date(date.getTime() + PH_OFFSET_MS);
  const month = SHORT_MONTHS[ph.getUTCMonth()];
  const day = ph.getUTCDate();
  const year = ph.getUTCFullYear();
  let hours = ph.getUTCHours();
  const minutes = pad2(ph.getUTCMinutes());
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${month} ${day}, ${year}, ${hours}:${minutes} ${ampm}`;
}

/**
 * Generates a clean, recognizable backup filename with Philippine local date and time.
 */
export function buildBackupFileName(now: Date = new Date()): string {
  const ph = new Date(now.getTime() + PH_OFFSET_MS);
  const yyyy = ph.getUTCFullYear();
  const mm = pad2(ph.getUTCMonth() + 1);
  const dd = pad2(ph.getUTCDate());
  const hh = pad2(ph.getUTCHours());
  const min = pad2(ph.getUTCMinutes());
  return `JoSync-Backup-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isNullableString(val: unknown): val is string | null | undefined {
  return val === null || val === undefined || typeof val === 'string';
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function computeCounts(data: JoSyncBackupData): BackupTableCounts {
  return {
    categories: data.categories.length,
    stores: data.stores.length,
    products: data.products.length,
    borrowers: data.borrowers.length,
    borrowed_items: data.borrowed_items.length,
    payments: data.payments.length,
    daily_sales: data.daily_sales.length,
    shopping_lists: data.shopping_lists.length,
    shopping_list_items: data.shopping_list_items.length,
  };
}

/**
 * Validates raw JSON text from a backup file for structure, version compatibility,
 * field validity, primary key uniqueness, and foreign key referential integrity.
 */
export function parseAndValidateBackup(rawText: string): BackupValidationResult {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return { valid: false, error: 'The selected backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      error: 'The selected file is not a valid JoSync backup file.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      error: 'The selected file does not have a valid backup format.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.format !== BACKUP_FORMAT) {
    return {
      valid: false,
      error: 'This file is not a JoSync backup file.',
    };
  }

  if (obj.formatVersion !== BACKUP_FORMAT_VERSION) {
    return {
      valid: false,
      error: `Unsupported backup format version (${String(obj.formatVersion)}).`,
    };
  }

  const schemaVersion = obj.schemaVersion;
  if (
    typeof schemaVersion !== 'number' ||
    !Number.isInteger(schemaVersion) ||
    schemaVersion < 1 ||
    schemaVersion > LATEST_VERSION
  ) {
    return {
      valid: false,
      error: `This backup was created with an incompatible database version (${String(
        schemaVersion
      )}). Please update JoSync before restoring.`,
    };
  }

  if (!isNonEmptyString(obj.createdAt) || isNaN(new Date(obj.createdAt).getTime())) {
    return {
      valid: false,
      error: 'The backup file is missing a valid backup date.',
    };
  }

  if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
    return {
      valid: false,
      error: 'The backup file is missing application data.',
    };
  }

  const rawData = obj.data as Record<string, unknown>;
  const requiredTables: Array<keyof JoSyncBackupData> = [
    'categories',
    'stores',
    'products',
    'borrowers',
    'borrowed_items',
    'payments',
    'daily_sales',
    'shopping_lists',
    'shopping_list_items',
  ];

  for (const table of requiredTables) {
    if (!Array.isArray(rawData[table])) {
      return {
        valid: false,
        error: `The backup file is incomplete (missing "${table}" records).`,
      };
    }
  }

  const data = rawData as unknown as JoSyncBackupData;

  // Validate primary keys & required fields per table
  const categoryIds = new Set<string>();
  for (const row of data.categories) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.name) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.icon) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid category record.' };
    }
    if (categoryIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate category IDs.' };
    }
    categoryIds.add(row.id);
  }

  const storeIds = new Set<string>();
  for (const row of data.stores) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.name) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid store record.' };
    }
    if (storeIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate store IDs.' };
    }
    storeIds.add(row.id);
  }

  const productIds = new Set<string>();
  for (const row of data.products) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.category_id) ||
      !isNonEmptyString(row.name) ||
      !['high', 'low', 'out'].includes(row.stock_status) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.store_id) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid product record.' };
    }
    if (productIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate product IDs.' };
    }
    if (!categoryIds.has(row.category_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a product references a missing category.',
      };
    }
    if (row.store_id && !storeIds.has(row.store_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a product references a missing store.',
      };
    }
    productIds.add(row.id);
  }

  const borrowerIds = new Set<string>();
  for (const row of data.borrowers) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.name) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.contact_number) ||
      !isNullableString(row.address) ||
      !isNullableString(row.notes) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid borrower record.' };
    }
    if (borrowerIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate borrower IDs.' };
    }
    borrowerIds.add(row.id);
  }

  const borrowedItemIds = new Set<string>();
  for (const row of data.borrowed_items) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.borrower_id) ||
      !['product', 'cash'].includes(row.item_type) ||
      !isNonEmptyString(row.item_name) ||
      !isFiniteNumber(row.amount) ||
      row.amount < 0 ||
      !isNonEmptyString(row.borrowed_at) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.product_id) ||
      !isNullableString(row.notes) ||
      !isNullableString(row.deleted_at) ||
      !isNullableString(row.cancellation_reason)
    ) {
      return { valid: false, error: 'Backup contains an invalid borrowing record.' };
    }
    if (borrowedItemIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate borrowing IDs.' };
    }
    if (!borrowerIds.has(row.borrower_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a borrowing record references a missing borrower.',
      };
    }
    if (row.product_id && !productIds.has(row.product_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a borrowing record references a missing product.',
      };
    }
    borrowedItemIds.add(row.id);
  }

  const paymentIds = new Set<string>();
  for (const row of data.payments) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.borrower_id) ||
      !isFiniteNumber(row.amount) ||
      row.amount <= 0 ||
      !isNonEmptyString(row.payment_date) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.notes) ||
      !isNullableString(row.deleted_at) ||
      !isNullableString(row.cancellation_reason)
    ) {
      return { valid: false, error: 'Backup contains an invalid payment record.' };
    }
    if (paymentIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate payment IDs.' };
    }
    if (!borrowerIds.has(row.borrower_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a payment references a missing borrower.',
      };
    }
    paymentIds.add(row.id);
  }

  const dailySaleIds = new Set<string>();
  const dailySaleDates = new Set<string>();
  for (const row of data.daily_sales) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.sales_date) ||
      !isFiniteNumber(row.total_amount) ||
      row.total_amount < 0 ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.notes) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid daily sales record.' };
    }
    if (dailySaleIds.has(row.id) || dailySaleDates.has(row.sales_date)) {
      return { valid: false, error: 'Backup contains duplicate daily sales entries.' };
    }
    dailySaleIds.add(row.id);
    dailySaleDates.add(row.sales_date);
  }

  const shoppingListIds = new Set<string>();
  for (const row of data.shopping_lists) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.shopping_date) ||
      !['active', 'completed'].includes(row.status) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid shopping list record.' };
    }
    if (shoppingListIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate shopping list IDs.' };
    }
    shoppingListIds.add(row.id);
  }

  const shoppingListItemIds = new Set<string>();
  for (const row of data.shopping_list_items) {
    if (
      !row ||
      !isNonEmptyString(row.id) ||
      !isNonEmptyString(row.shopping_list_id) ||
      !isNonEmptyString(row.product_id) ||
      !['low', 'out'].includes(row.status_at_creation) ||
      (row.purchased !== 0 && row.purchased !== 1) ||
      !isNonEmptyString(row.created_at) ||
      !isNonEmptyString(row.updated_at) ||
      !isNullableString(row.deleted_at)
    ) {
      return { valid: false, error: 'Backup contains an invalid shopping list item.' };
    }
    if (shoppingListItemIds.has(row.id)) {
      return { valid: false, error: 'Backup contains duplicate shopping list item IDs.' };
    }
    if (!shoppingListIds.has(row.shopping_list_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a shopping list item references a missing list.',
      };
    }
    if (!productIds.has(row.product_id)) {
      return {
        valid: false,
        error: 'Backup integrity check failed: a shopping list item references a missing product.',
      };
    }
    shoppingListItemIds.add(row.id);
  }

  const normalizedPayload: JoSyncBackupPayload = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: isNonEmptyString(obj.appVersion) ? obj.appVersion : BACKUP_APP_VERSION,
    schemaVersion,
    createdAt: obj.createdAt,
    createdAtPH: isNonEmptyString(obj.createdAtPH)
      ? obj.createdAtPH
      : formatPHDateTime(obj.createdAt),
    counts: computeCounts(data),
    data,
  };

  return { valid: true, payload: normalizedPayload };
}

export const backupService = {
  /**
   * Creates a full, consistent snapshot of all 9 SQLite tables (including archived
   * and historical records) for local backup export or automatic pre-restore recovery.
   */
  async createBackupPayload(): Promise<JoSyncBackupPayload> {
    const db = getDatabase();

    let schemaVersion = LATEST_VERSION;
    try {
      const versionRows = await db.getAllAsync<Record<string, number>>('PRAGMA user_version;');
      if (versionRows.length > 0) {
        schemaVersion = Object.values(versionRows[0])[0] ?? LATEST_VERSION;
      }
    } catch {
      schemaVersion = LATEST_VERSION;
    }

    const categories = await db.getAllAsync<Category>('SELECT * FROM categories;');
    const stores = await db.getAllAsync<Store>('SELECT * FROM stores;');
    const products = await db.getAllAsync<Product>('SELECT * FROM products;');
    const borrowers = await db.getAllAsync<Borrower>('SELECT * FROM borrowers;');
    const borrowed_items = await db.getAllAsync<BorrowedItem>('SELECT * FROM borrowed_items;');
    const payments = await db.getAllAsync<Payment>('SELECT * FROM payments;');
    const daily_sales = await db.getAllAsync<DailySale>('SELECT * FROM daily_sales;');
    const shopping_lists = await db.getAllAsync<ShoppingList>('SELECT * FROM shopping_lists;');
    const shopping_list_items = await db.getAllAsync<ShoppingListItem>(
      'SELECT * FROM shopping_list_items;'
    );

    const data: JoSyncBackupData = {
      categories,
      stores,
      products,
      borrowers,
      borrowed_items,
      payments,
      daily_sales,
      shopping_lists,
      shopping_list_items,
    };

    const now = new Date();
    return {
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      appVersion: BACKUP_APP_VERSION,
      schemaVersion: schemaVersion || LATEST_VERSION,
      createdAt: now.toISOString(),
      createdAtPH: formatPHDateTime(now),
      counts: computeCounts(data),
      data,
    };
  },

  /**
   * Validates and atomically restores a JoSync backup payload inside a single
   * SQLite transaction. Automatically triggers `onCreateRecoveryBackup` before
   * touching the live database so the previous state is protected.
   */
  async restoreBackupPayload(
    payload: JoSyncBackupPayload,
    options?: {
      onCreateRecoveryBackup?: (currentSnapshot: JoSyncBackupPayload) => Promise<void>;
    }
  ): Promise<{ restoredCounts: BackupTableCounts }> {
    // 1. Re-validate payload before making any changes
    const validation = parseAndValidateBackup(JSON.stringify(payload));
    if (validation.valid === false) {
      throw new Error(validation.error);
    }

    const validData = validation.payload.data;

    // 2. Automatically capture a recovery backup of the current database BEFORE replacing it
    if (options?.onCreateRecoveryBackup) {
      const currentSnapshot = await this.createBackupPayload();
      await options.onCreateRecoveryBackup(currentSnapshot);
    }

    // 3. Atomically replace all tables inside a single SQLite transaction
    await runInTransaction(async () => {
      const db = getDatabase();

      // Delete existing rows in child-to-parent order (respects PRAGMA foreign_keys = ON)
      await db.runAsync('DELETE FROM shopping_list_items;');
      await db.runAsync('DELETE FROM shopping_lists;');
      await db.runAsync('DELETE FROM payments;');
      await db.runAsync('DELETE FROM borrowed_items;');
      await db.runAsync('DELETE FROM products;');
      await db.runAsync('DELETE FROM borrowers;');
      await db.runAsync('DELETE FROM stores;');
      await db.runAsync('DELETE FROM categories;');
      await db.runAsync('DELETE FROM daily_sales;');

      // Insert restored rows in parent-to-child order
      for (const c of validData.categories) {
        await db.runAsync(
          `INSERT INTO categories (id, name, icon, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?);`,
          [c.id, c.name, c.icon ?? null, c.created_at, c.updated_at, c.deleted_at ?? null]
        );
      }

      for (const s of validData.stores) {
        await db.runAsync(
          `INSERT INTO stores (id, name, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?);`,
          [s.id, s.name, s.created_at, s.updated_at, s.deleted_at ?? null]
        );
      }

      for (const p of validData.products) {
        await db.runAsync(
          `INSERT INTO products (id, category_id, store_id, name, stock_status, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            p.id,
            p.category_id,
            p.store_id ?? null,
            p.name,
            p.stock_status,
            p.created_at,
            p.updated_at,
            p.deleted_at ?? null,
          ]
        );
      }

      for (const b of validData.borrowers) {
        await db.runAsync(
          `INSERT INTO borrowers (id, name, contact_number, address, notes, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            b.id,
            b.name,
            b.contact_number ?? null,
            b.address ?? null,
            b.notes ?? null,
            b.created_at,
            b.updated_at,
            b.deleted_at ?? null,
          ]
        );
      }

      for (const bi of validData.borrowed_items) {
        const qty = typeof bi.quantity === 'number' && bi.quantity >= 1 ? Math.floor(bi.quantity) : 1;
        await db.runAsync(
          `INSERT INTO borrowed_items (id, borrower_id, product_id, item_type, item_name, amount, notes, borrowed_at, created_at, updated_at, deleted_at, cancellation_reason, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            bi.id,
            bi.borrower_id,
            bi.product_id ?? null,
            bi.item_type,
            bi.item_name,
            bi.amount,
            bi.notes ?? null,
            bi.borrowed_at,
            bi.created_at,
            bi.updated_at,
            bi.deleted_at ?? null,
            bi.cancellation_reason ?? null,
            qty,
          ]
        );
      }

      for (const pay of validData.payments) {
        await db.runAsync(
          `INSERT INTO payments (id, borrower_id, amount, payment_date, notes, created_at, updated_at, deleted_at, cancellation_reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            pay.id,
            pay.borrower_id,
            pay.amount,
            pay.payment_date,
            pay.notes ?? null,
            pay.created_at,
            pay.updated_at,
            pay.deleted_at ?? null,
            pay.cancellation_reason ?? null,
          ]
        );
      }

      for (const sale of validData.daily_sales) {
        await db.runAsync(
          `INSERT INTO daily_sales (id, sales_date, total_amount, notes, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            sale.id,
            sale.sales_date,
            sale.total_amount,
            sale.notes ?? null,
            sale.created_at,
            sale.updated_at,
            sale.deleted_at ?? null,
          ]
        );
      }

      for (const sl of validData.shopping_lists) {
        await db.runAsync(
          `INSERT INTO shopping_lists (id, shopping_date, status, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?);`,
          [sl.id, sl.shopping_date, sl.status, sl.created_at, sl.updated_at, sl.deleted_at ?? null]
        );
      }

      for (const sli of validData.shopping_list_items) {
        await db.runAsync(
          `INSERT INTO shopping_list_items (id, shopping_list_id, product_id, status_at_creation, purchased, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            sli.id,
            sli.shopping_list_id,
            sli.product_id,
            sli.status_at_creation,
            sli.purchased,
            sli.created_at,
            sli.updated_at,
            sli.deleted_at ?? null,
          ]
        );
      }

      // Final SQLite-level foreign key verification inside the transaction
      const fkViolations = await db.getAllAsync<Record<string, unknown>>('PRAGMA foreign_key_check;');
      if (fkViolations.length > 0) {
        throw new Error(
          'Restore aborted because the backup data failed database integrity checks.'
        );
      }
    });

    // Refresh cached integrity report after successful restore
    await refreshIntegrityReport();

    return {
      restoredCounts: validation.payload.counts,
    };
  },
};
