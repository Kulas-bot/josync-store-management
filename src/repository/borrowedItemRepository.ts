import { getDatabase } from '../database';
import { BorrowedItem } from '../types/db';
import { generateUUID } from '../utils/uuid';
import { getTodayPHDateString } from '../utils/date';

export const borrowedItemRepository = {
  async createBorrowedItem(
    borrowerId: string,
    itemType: 'product' | 'cash',
    itemName: string,
    amount: number,
    productId?: string | null,
    notes?: string | null,
    borrowedAt?: string,
    quantity: number = 1
  ): Promise<BorrowedItem> {
    const db = getDatabase();
    const id = generateUUID();
    const now = new Date().toISOString();
    const finalBorrowedAt = borrowedAt ?? getTodayPHDateString();

    await db.runAsync(
      `INSERT INTO borrowed_items (
        id, borrower_id, product_id, item_type, item_name, amount, notes, borrowed_at, created_at, updated_at, deleted_at, quantity
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?);`,
      [
        id,
        borrowerId,
        productId ?? null,
        itemType,
        itemName,
        amount,
        notes ?? null,
        finalBorrowedAt,
        now,
        now,
        quantity
      ]
    );

    const item = await this.getBorrowedItemById(id);
    if (!item) {
      throw new Error(`Failed to retrieve newly created borrowed item with ID ${id}`);
    }
    return item;
  },

  async getBorrowedItemById(id: string): Promise<BorrowedItem | null> {
    const db = getDatabase();
    const result = await db.getFirstAsync<BorrowedItem>(
      `SELECT * FROM borrowed_items WHERE id = ? AND deleted_at IS NULL;`,
      [id]
    );
    return result;
  },

  async getBorrowedItemByIdIncludingCancelled(id: string): Promise<BorrowedItem | null> {
    const db = getDatabase();
    const result = await db.getFirstAsync<BorrowedItem>(
      `SELECT * FROM borrowed_items WHERE id = ?;`,
      [id]
    );
    return result;
  },

  async getBorrowedItemsByBorrower(borrowerId: string): Promise<BorrowedItem[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<BorrowedItem>(
      `SELECT * FROM borrowed_items WHERE borrower_id = ? AND deleted_at IS NULL ORDER BY borrowed_at DESC, created_at DESC;`,
      [borrowerId]
    );
    return results;
  },

  async getAllBorrowedItemsByBorrowerIncludingCancelled(borrowerId: string): Promise<BorrowedItem[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<BorrowedItem>(
      `SELECT * FROM borrowed_items WHERE borrower_id = ? ORDER BY borrowed_at DESC, created_at DESC;`,
      [borrowerId]
    );
    return results;
  },

  async updateBorrowedItem(
    _id: string,
    _updates: Partial<Pick<BorrowedItem, 'item_name' | 'amount' | 'borrowed_at' | 'notes' | 'quantity'>>
  ): Promise<void> {
    throw new Error('Finalized borrowing transactions are read-only and cannot be edited.');
  },

  async cancelBorrowedItem(_id: string, _cancellationReason?: string | null): Promise<void> {
    throw new Error('Finalized borrowing transactions are immutable and cannot be cancelled.');
  },

  async deleteBorrowedItem(_id: string): Promise<void> {
    throw new Error('Finalized borrowing transactions are immutable and cannot be deleted.');
  },

  async getAllBorrowedItems(): Promise<BorrowedItem[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<BorrowedItem>(
      `SELECT * FROM borrowed_items WHERE deleted_at IS NULL ORDER BY borrowed_at DESC;`
    );
    return results;
  }
};
