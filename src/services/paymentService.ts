import { runInTransaction } from '../database';
import { paymentRepository } from '../repository/paymentRepository';
import { borrowedItemRepository } from '../repository/borrowedItemRepository';
import {
  assertBorrowerActive,
  borrowerService,
  validateProposedBorrowerTimeline,
} from './borrowerService';
import { Payment } from '../types/db';
import { comparePHDatesDesc, isFuturePHDate, toPHDateString } from '../utils/date';
import { validateWholePesoAmount } from '../utils/money';

// Recent payment cache for double payment prevention
interface RecentPayment {
  borrowerId: string;
  amount: number;
  timestamp: number;
}

const recentPaymentsCache: RecentPayment[] = [];
const DEBOUNCE_TIME_MS = 5000; // 5 seconds threshold

export const paymentService = {
  async validatePayment(borrowerId: string, amount: number, paymentDate: string): Promise<number> {
    // 1. Ensure borrower exists and is not archived
    await assertBorrowerActive(borrowerId);

    // 2. Validate whole-peso positive amount
    validateWholePesoAmount(amount, 'Payment amount');

    // 3. Validate payment date
    if (!paymentDate || !paymentDate.trim()) {
      throw new Error('Payment date is required.');
    }

    let normalizedDate: string;
    try {
      normalizedDate = toPHDateString(paymentDate);
    } catch {
      throw new Error('Invalid payment date.');
    }

    if (isFuturePHDate(normalizedDate)) {
      throw new Error('Payment date cannot be in the future.');
    }

    // 4. Validate balance and chronological historical consistency
    const currentBalance = await borrowerService.getCurrentBalance(borrowerId);
    if (currentBalance === 0) {
      throw new Error('No outstanding balance.');
    }

    if (amount > currentBalance) {
      throw new Error('Payment cannot be greater than the outstanding balance.');
    }

    const [currentBorrowed, currentPayments] = await Promise.all([
      borrowedItemRepository.getBorrowedItemsByBorrower(borrowerId),
      paymentRepository.getPaymentsByBorrower(borrowerId),
    ]);

    const nowIso = new Date().toISOString();
    const candidatePayment: Payment = {
      id: '__candidate__',
      borrower_id: borrowerId,
      amount,
      payment_date: normalizedDate,
      notes: null,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    };

    validateProposedBorrowerTimeline(
      currentBorrowed,
      currentPayments,
      currentBorrowed,
      [...currentPayments, candidatePayment],
      {
        context: 'create-payment',
        checkPaymentDate: normalizedDate,
        targetTransactionKey: 'payment:__candidate__',
      }
    );

    return currentBalance;
  },

  async recordPayment(
    borrowerId: string,
    amount: number,
    paymentDate: string,
    notes?: string | null
  ): Promise<{ payment: Payment; updatedBalance: number }> {
    const result = await runInTransaction(async () => {
      // 1. Validate borrower active, whole-peso amount, date, and timeline consistency
      await this.validatePayment(borrowerId, amount, paymentDate);

      // 2. Double payment protection
      const now = Date.now();
      const cutoff = now - DEBOUNCE_TIME_MS;
      const activeCache = recentPaymentsCache.filter((p) => p.timestamp > cutoff);
      recentPaymentsCache.length = 0;
      recentPaymentsCache.push(...activeCache);

      const isDuplicate = recentPaymentsCache.some(
        (p) =>
          p.borrowerId === borrowerId &&
          p.amount === amount &&
          now - p.timestamp < DEBOUNCE_TIME_MS
      );
      if (isDuplicate) {
        throw new Error('Duplicate payment submission detected. Please wait a moment.');
      }

      // 3. Save Payment (normalized to Philippine calendar date YYYY-MM-DD)
      const normalizedPaymentDate = toPHDateString(paymentDate);
      const payment = await paymentRepository.createPayment(
        borrowerId,
        amount,
        normalizedPaymentDate,
        notes ? notes.trim() : null
      );

      // 4. Recalculate balance inside the same transaction
      const updatedBalance = await borrowerService.getCurrentBalance(borrowerId);

      return { payment, updatedBalance, timestamp: now };
    });

    // Only record in debounce cache after transaction commits successfully
    recentPaymentsCache.push({
      borrowerId,
      amount,
      timestamp: result.timestamp,
    });

    return {
      payment: result.payment,
      updatedBalance: result.updatedBalance,
    };
  },

  async updatePayment(
    _id: string,
    _updates: {
      amount?: number;
      paymentDate?: string;
      notes?: string | null;
    }
  ): Promise<{ payment: Payment; updatedBalance: number }> {
    throw new Error('Finalized payment transactions are read-only and cannot be edited.');
  },

  async cancelPayment(
    _id: string,
    _cancellationReason?: string | null
  ): Promise<{ updatedBalance: number }> {
    throw new Error('Finalized payment transactions are immutable and cannot be cancelled.');
  },

  async deletePayment(_id: string): Promise<{ updatedBalance: number }> {
    throw new Error('Finalized payment transactions are immutable and cannot be deleted.');
  },

  async getPaymentById(id: string): Promise<Payment | null> {
    return await paymentRepository.getPaymentById(id);
  },

  async getBorrowerPaymentHistory(borrowerId: string): Promise<Payment[]> {
    const payments = await paymentRepository.getPaymentsByBorrower(borrowerId);
    return [...payments].sort((a, b) =>
      comparePHDatesDesc(a.payment_date, b.payment_date, a.created_at, b.created_at)
    );
  },

  async getPaymentSummary(borrowerId: string): Promise<{
    totalPayments: number;
    count: number;
    mostRecentPayment: Payment | null;
    mostRecentPaymentDate: string | null;
  }> {
    const payments = await this.getBorrowerPaymentHistory(borrowerId);
    const totalPayments = payments.reduce((sum, p) => sum + p.amount, 0);

    return {
      totalPayments,
      count: payments.length,
      mostRecentPayment: payments.length > 0 ? payments[0] : null,
      mostRecentPaymentDate: payments.length > 0 ? payments[0].payment_date : null,
    };
  },
};
