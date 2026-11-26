import { getDatabase } from '../database';
import { Payment } from '../types/db';
import { generateUUID } from '../utils/uuid';

export const paymentRepository = {
  async createPayment(borrowerId: string, amount: number, paymentDate: string, notes?: string | null): Promise<Payment> {
    const db = getDatabase();
    const id = generateUUID();
    const now = new Date().toISOString();
    
    await db.runAsync(
      `INSERT INTO payments (id, borrower_id, amount, payment_date, notes, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL);`,
      [id, borrowerId, amount, paymentDate, notes ?? null, now, now]
    );

    const payment = await this.getPaymentById(id);
    if (!payment) {
      throw new Error(`Failed to retrieve newly created payment with ID ${id}`);
    }
    return payment;
  },

  async getPaymentById(id: string): Promise<Payment | null> {
    const db = getDatabase();
    const result = await db.getFirstAsync<Payment>(
      `SELECT * FROM payments WHERE id = ? AND deleted_at IS NULL;`,
      [id]
    );
    return result;
  },

  async getPaymentByIdIncludingCancelled(id: string): Promise<Payment | null> {
    const db = getDatabase();
    const result = await db.getFirstAsync<Payment>(
      `SELECT * FROM payments WHERE id = ?;`,
      [id]
    );
    return result;
  },

  async getPaymentsByBorrower(borrowerId: string): Promise<Payment[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<Payment>(
      `SELECT * FROM payments WHERE borrower_id = ? AND deleted_at IS NULL ORDER BY payment_date DESC, created_at DESC;`,
      [borrowerId]
    );
    return results;
  },

  async getAllPaymentsByBorrowerIncludingCancelled(borrowerId: string): Promise<Payment[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<Payment>(
      `SELECT * FROM payments WHERE borrower_id = ? ORDER BY payment_date DESC, created_at DESC;`,
      [borrowerId]
    );
    return results;
  },

  async getAllPayments(): Promise<Payment[]> {
    const db = getDatabase();
    const results = await db.getAllAsync<Payment>(
      `SELECT * FROM payments WHERE deleted_at IS NULL ORDER BY payment_date DESC, created_at DESC;`
    );
    return results;
  },

  async updatePayment(
    _id: string,
    _updates: Partial<Pick<Payment, 'amount' | 'payment_date' | 'notes'>>
  ): Promise<void> {
    throw new Error('Finalized payment transactions are read-only and cannot be edited.');
  },

  async cancelPayment(_id: string, _cancellationReason?: string | null): Promise<void> {
    throw new Error('Finalized payment transactions are immutable and cannot be cancelled.');
  },

  async deletePayment(_id: string): Promise<void> {
    throw new Error('Finalized payment transactions are immutable and cannot be deleted.');
  }
};
