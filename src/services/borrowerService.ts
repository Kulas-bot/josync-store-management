import { runInTransaction } from '../database';
import { borrowerRepository } from '../repository/borrowerRepository';
import { borrowedItemRepository } from '../repository/borrowedItemRepository';
import { paymentRepository } from '../repository/paymentRepository';
import { productRepository } from '../repository/productRepository';
import { Borrower, BorrowedItem, Payment } from '../types/db';
import {
  comparePHDatesDesc,
  formatDisplayDate,
  getTodayPHDateString,
  isFuturePHDate,
  toPHDateString,
  tryToPHDateString,
} from '../utils/date';
import {
  validatePositiveIntegerQuantity,
  validateWholePesoAmount,
} from '../utils/money';

export type BorrowerStatus = 'NEW' | 'PAID' | 'PARTIAL' | 'UNPAID';
export type BorrowerTransactionType = 'borrow' | 'payment';

export interface BorrowerTransaction {
  id: string;
  type: BorrowerTransactionType;
  transactionDate: string;
  normalizedDate: string;
  createdAt: string;
  amount: number;
  itemType?: 'cash' | 'product';
  itemName?: string;
  quantity?: number;
  unitPrice?: number;
  notes: string | null;
  runningBalance: number | null;
  hasNegativeBalanceWarning: boolean;
  isCancelled: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface BorrowerTransactionHistoryResult {
  transactions: BorrowerTransaction[];
  hasHistoricalInconsistency: boolean;
  finalBalance: number;
  totalBorrowed: number;
  totalPayments: number;
}

export interface TimelineValidationOptions {
  context:
    | 'create-borrow'
    | 'update-borrow'
    | 'cancel-borrow'
    | 'delete-borrow'
    | 'create-payment'
    | 'update-payment'
    | 'cancel-payment'
    | 'delete-payment';
  checkPaymentDate?: string;
  targetTransactionKey?: string;
}

/**
 * Converts a peso amount to integer hundredths solely to avoid IEEE-754
 * floating-point drift when summing existing records (including any legacy decimals).
 */
function toExactScale(amount: number): number {
  return Math.round(amount * 100);
}

function fromExactScale(scaled: number): number {
  return scaled / 100;
}

/**
 * Deterministic chronological comparison (oldest -> newest) for unified transactions:
 * 1. Actual transaction date (Philippine Time YYYY-MM-DD) ascending
 * 2. Record creation timestamp (created_at) ascending
 * 3. Transaction type ('borrow' before 'payment' on identical timestamps)
 * 4. Stable record identifier (id) ascending
 */
function compareTransactionsChronological(
  a: Pick<BorrowerTransaction, 'normalizedDate' | 'createdAt' | 'type' | 'id'>,
  b: Pick<BorrowerTransaction, 'normalizedDate' | 'createdAt' | 'type' | 'id'>
): number {
  if (a.normalizedDate !== b.normalizedDate) {
    return a.normalizedDate.localeCompare(b.normalizedDate);
  }
  if (a.createdAt !== b.createdAt) {
    return a.createdAt.localeCompare(b.createdAt);
  }
  if (a.type !== b.type) {
    return a.type === 'borrow' ? -1 : 1;
  }
  return a.id.localeCompare(b.id);
}

interface TimelineStep {
  key: string;
  type: BorrowerTransactionType;
  normalizedDate: string;
  createdAt: string;
  id: string;
  amountScaled: number;
  runningScaled: number;
}

function computeTimelineSteps(
  borrowedItems: BorrowedItem[],
  payments: Payment[]
): {
  steps: TimelineStep[];
  totalBorrowedScaled: number;
  totalPaymentsScaled: number;
  finalBalanceScaled: number;
  earliestBorrowDate: string | null;
} {
  const entries: Array<Omit<TimelineStep, 'runningScaled'>> = [
    ...borrowedItems.map((item) => ({
      key: `borrow:${item.id}`,
      type: 'borrow' as const,
      normalizedDate: tryToPHDateString(item.borrowed_at) ?? '',
      createdAt: item.created_at,
      id: item.id,
      amountScaled: toExactScale(item.amount),
    })),
    ...payments.map((payment) => ({
      key: `payment:${payment.id}`,
      type: 'payment' as const,
      normalizedDate: tryToPHDateString(payment.payment_date) ?? '',
      createdAt: payment.created_at,
      id: payment.id,
      amountScaled: toExactScale(payment.amount),
    })),
  ];

  entries.sort(compareTransactionsChronological);

  let runningScaled = 0;
  let totalBorrowedScaled = 0;
  let totalPaymentsScaled = 0;
  let earliestBorrowDate: string | null = null;

  const steps: TimelineStep[] = entries.map((entry) => {
    if (entry.type === 'borrow') {
      totalBorrowedScaled += entry.amountScaled;
      runningScaled += entry.amountScaled;
      if (
        entry.normalizedDate &&
        (earliestBorrowDate === null || entry.normalizedDate < earliestBorrowDate)
      ) {
        earliestBorrowDate = entry.normalizedDate;
      }
    } else {
      totalPaymentsScaled += entry.amountScaled;
      runningScaled -= entry.amountScaled;
    }

    return {
      ...entry,
      runningScaled,
    };
  });

  return {
    steps,
    totalBorrowedScaled,
    totalPaymentsScaled,
    finalBalanceScaled: runningScaled,
    earliestBorrowDate,
  };
}

/**
 * Validates that a proposed transaction addition, edit, or deletion preserves
 * total balance non-negativity, payment-after-first-borrowing ordering, and
 * chronological historical balance consistency — without silently altering
 * any pre-existing legacy inconsistent records.
 */
export function validateProposedBorrowerTimeline(
  currentBorrowed: BorrowedItem[],
  currentPayments: Payment[],
  nextBorrowed: BorrowedItem[],
  nextPayments: Payment[],
  options: TimelineValidationOptions
): void {
  const currentTimeline = computeTimelineSteps(currentBorrowed, currentPayments);
  const nextTimeline = computeTimelineSteps(nextBorrowed, nextPayments);

  const isBorrowRemoval =
    options.context === 'cancel-borrow' || options.context === 'delete-borrow';

  // 1. Payments must never exceed total borrowed
  if (nextTimeline.finalBalanceScaled < 0) {
    if (isBorrowRemoval) {
      throw new Error(
        'Cannot cancel this borrowing record because total payments would exceed total borrowed.'
      );
    }
    if (options.context === 'update-borrow') {
      throw new Error(
        'Cannot save this change because total payments would exceed total borrowed.'
      );
    }
    throw new Error('Payment cannot be greater than the outstanding balance.');
  }

  // 2. Payment dates cannot be earlier than the borrower's first recorded borrowing date
  if (options.context === 'create-payment' || options.context === 'update-payment') {
    if (!nextTimeline.earliestBorrowDate) {
      throw new Error('Cannot record a payment when there are no borrowed items.');
    }
    if (
      options.checkPaymentDate &&
      options.checkPaymentDate < nextTimeline.earliestBorrowDate
    ) {
      throw new Error(
        `Payment date cannot be earlier than the first borrowing date (${formatDisplayDate(
          nextTimeline.earliestBorrowDate
        )}).`
      );
    }
  }

  // 3. Editing or cancelling a borrowing must not strand an existing payment before the first borrowing
  if (
    (options.context === 'update-borrow' || isBorrowRemoval) &&
    nextPayments.length > 0
  ) {
    if (!nextTimeline.earliestBorrowDate) {
      throw new Error(
        'Cannot cancel this borrowing record because this borrower already has recorded payments.'
      );
    }

    const prevEarliest = currentTimeline.earliestBorrowDate;
    for (const payment of nextPayments) {
      const payDate = tryToPHDateString(payment.payment_date);
      if (!payDate) continue;
      const wasAlreadyBeforeEarliest = prevEarliest !== null && payDate < prevEarliest;
      if (!wasAlreadyBeforeEarliest && payDate < nextTimeline.earliestBorrowDate) {
        throw new Error(
          isBorrowRemoval
            ? `Cannot cancel this borrowing record because a payment was already recorded on ${formatDisplayDate(
                payDate
              )}.`
            : `Cannot save this change because a payment was already recorded on ${formatDisplayDate(
                payDate
              )}.`
        );
      }
    }
  }

  // 4. Historical running balance consistency check
  const prevRunningByKey = new Map<string, number>();
  for (const step of currentTimeline.steps) {
    prevRunningByKey.set(step.key, step.runningScaled);
  }

  for (const step of nextTimeline.steps) {
    if (step.runningScaled >= 0) {
      continue;
    }

    // The newly created or modified transaction itself must never create a negative balance
    if (options.targetTransactionKey && step.key === options.targetTransactionKey) {
      throw new Error(
        `This transaction would create a negative balance on ${formatDisplayDate(
          step.normalizedDate
        )}. Please check the date and amount.`
      );
    }

    const prevBalance = prevRunningByKey.get(step.key);
    const wasAlreadyNegativeAndNotWorsened =
      prevBalance !== undefined &&
      prevBalance < 0 &&
      step.runningScaled >= prevBalance;

    if (!wasAlreadyNegativeAndNotWorsened) {
      if (isBorrowRemoval) {
        throw new Error(
          `Cannot cancel this borrowing record because it would create a negative balance on ${formatDisplayDate(
            step.normalizedDate
          )}.`
        );
      }
      throw new Error(
        `This change would create an invalid negative balance on ${formatDisplayDate(
          step.normalizedDate
        )}. Please check the date and amount.`
      );
    }
  }
}

/**
 * Verifies a borrower exists and is not archived.
 * Must be called by all write/mutation service operations on borrower transactions.
 */
export async function assertBorrowerActive(borrowerId: string): Promise<Borrower> {
  const borrower = await borrowerRepository.getBorrowerById(borrowerId);
  if (!borrower) {
    throw new Error('Borrower could not be found.');
  }
  if (borrower.deleted_at !== null) {
    throw new Error('This borrower is archived. Restore the borrower before making changes.');
  }
  return borrower;
}

export function deriveBorrowerStatus(
  totalBorrowed: number,
  totalPayments: number,
  currentBalance: number
): BorrowerStatus {
  if (totalBorrowed <= 0) {
    return 'NEW';
  }
  if (currentBalance <= 0) {
    return 'PAID';
  }
  return totalPayments > 0 ? 'PARTIAL' : 'UNPAID';
}

export function getBorrowerStatusLabel(status: BorrowerStatus): string {
  switch (status) {
    case 'NEW':
      return 'New Borrower';
    case 'PAID':
      return 'Fully Paid';
    case 'PARTIAL':
      return 'Partially Paid';
    case 'UNPAID':
      return 'Unpaid';
  }
}

export interface BorrowerSummary {
  borrower: Borrower;
  totalBorrowed: number;
  totalPayments: number;
  currentBalance: number;
  status: BorrowerStatus;
  borrowedTransactionsCount: number;
  earliestBorrowingDate: string | null;
  mostRecentBorrowingDate: string | null;
  mostRecentPaymentDate: string | null;
}

export interface LedgerSummaryItem {
  id: string;
  name: string;
  contact_number: string | null;
  address: string | null;
  notes: string | null;
  totalBorrowed: number;
  totalPayments: number;
  currentBalance: number;
  status: BorrowerStatus;
  created_at: string;
}

export const borrowerService = {
  async createBorrower(
    name: string,
    contactNumber?: string,
    address?: string,
    notes?: string
  ): Promise<Borrower> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Borrower name is required.');
    }
    return await borrowerRepository.createBorrower(trimmedName, contactNumber, address, notes);
  },

  async getBorrowerById(id: string): Promise<Borrower | null> {
    return await borrowerRepository.getBorrowerById(id);
  },

  async getAllBorrowers(): Promise<Borrower[]> {
    return await borrowerRepository.getAllBorrowers();
  },

  async updateBorrower(
    id: string,
    updates: Partial<Pick<Borrower, 'name' | 'contact_number' | 'address' | 'notes'>>
  ): Promise<void> {
    await assertBorrowerActive(id);

    if (updates.name !== undefined) {
      const trimmedName = updates.name.trim();
      if (!trimmedName) {
        throw new Error('Borrower name is required.');
      }
      updates.name = trimmedName;
    }
    await borrowerRepository.updateBorrower(id, updates);
  },

  async deleteBorrower(id: string): Promise<void> {
    await assertBorrowerActive(id);
    const balance = await this.getCurrentBalance(id);
    if (balance > 0) {
      throw new Error(
        `Cannot delete borrower with an outstanding balance of ₱${balance.toFixed(2)}.`
      );
    }
    await borrowerRepository.deleteBorrower(id);
  },

  async getArchivedBorrowers(): Promise<Borrower[]> {
    return await borrowerRepository.getArchivedBorrowers();
  },

  async restoreBorrower(id: string): Promise<void> {
    await borrowerRepository.restoreBorrower(id);
  },

  async searchBorrowers(nameQuery: string): Promise<Borrower[]> {
    const all = await borrowerRepository.getAllBorrowers();
    const query = nameQuery.toLowerCase().trim();
    return all.filter((b) => b.name.toLowerCase().includes(query));
  },

  async getBorrowerDetails(id: string): Promise<{
    borrower: Borrower;
    borrowedItems: BorrowedItem[];
    payments: Payment[];
    currentBalance: number;
    totalBorrowed: number;
    totalPayments: number;
    status: BorrowerStatus;
  }> {
    const borrower = await borrowerRepository.getBorrowerById(id);
    if (!borrower) {
      throw new Error('Borrower could not be found.');
    }

    const rawBorrowedItems = await borrowedItemRepository.getBorrowedItemsByBorrower(id);
    const rawPayments = await paymentRepository.getPaymentsByBorrower(id);
    const borrowedItems = [...rawBorrowedItems].sort((a, b) =>
      comparePHDatesDesc(a.borrowed_at, b.borrowed_at, a.created_at, b.created_at)
    );
    const payments = [...rawPayments].sort((a, b) =>
      comparePHDatesDesc(a.payment_date, b.payment_date, a.created_at, b.created_at)
    );

    const totalBorrowedScaled = borrowedItems.reduce(
      (sum, item) => sum + toExactScale(item.amount),
      0
    );
    const totalPaymentsScaled = payments.reduce(
      (sum, pay) => sum + toExactScale(pay.amount),
      0
    );
    const currentBalanceScaled = totalBorrowedScaled - totalPaymentsScaled;
    if (currentBalanceScaled < 0) {
      throw new Error('Payments exceed total borrowed amount.');
    }
    const totalBorrowed = fromExactScale(totalBorrowedScaled);
    const totalPayments = fromExactScale(totalPaymentsScaled);
    const currentBalance = fromExactScale(currentBalanceScaled);
    const status = deriveBorrowerStatus(totalBorrowed, totalPayments, currentBalance);

    return {
      borrower,
      borrowedItems,
      payments,
      currentBalance,
      totalBorrowed,
      totalPayments,
      status,
    };
  },

  async createBorrowedItem(
    borrowerId: string,
    itemType: 'product' | 'cash',
    amount: number,
    productId?: string | null,
    notes?: string | null,
    borrowedAt?: string,
    quantity: number = 1
  ): Promise<BorrowedItem> {
    // Validate amount as positive whole peso
    validateWholePesoAmount(amount, 'Borrowed amount');

    // Validate itemType
    if (itemType !== 'product' && itemType !== 'cash') {
      throw new Error('Invalid borrowed item type.');
    }

    // Validate quantity
    const validatedQuantity =
      itemType === 'product' ? validatePositiveIntegerQuantity(quantity) : 1;

    // Validate and normalize borrowing date in Philippine local time
    let normalizedBorrowedAt: string;
    if (borrowedAt !== undefined && borrowedAt !== null && borrowedAt.trim() !== '') {
      try {
        normalizedBorrowedAt = toPHDateString(borrowedAt);
      } catch {
        throw new Error('Invalid borrowing date.');
      }
      if (isFuturePHDate(normalizedBorrowedAt)) {
        throw new Error('Borrowing date cannot be in the future.');
      }
    } else {
      normalizedBorrowedAt = getTodayPHDateString();
    }

    return await runInTransaction(async () => {
      // Validate borrower exists and is not archived
      await assertBorrowerActive(borrowerId);

      let finalItemName = 'Cash';
      let finalProductId: string | null = null;

      if (itemType === 'product') {
        if (!productId) {
          throw new Error('Product is required for product borrowing.');
        }
        const product = await productRepository.getProductById(productId);
        if (!product) {
          throw new Error('Product could not be found.');
        }
        finalItemName = product.name;
        finalProductId = productId;
      }

      // Validate timeline consistency before inserting
      const [currentBorrowed, currentPayments] = await Promise.all([
        borrowedItemRepository.getBorrowedItemsByBorrower(borrowerId),
        paymentRepository.getPaymentsByBorrower(borrowerId),
      ]);

      const nowIso = new Date().toISOString();
      const candidateItem: BorrowedItem = {
        id: '__candidate__',
        borrower_id: borrowerId,
        product_id: finalProductId,
        item_type: itemType,
        item_name: finalItemName,
        amount,
        notes: notes ? notes.trim() : null,
        borrowed_at: normalizedBorrowedAt,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
        quantity: validatedQuantity,
      };

      validateProposedBorrowerTimeline(
        currentBorrowed,
        currentPayments,
        [...currentBorrowed, candidateItem],
        currentPayments,
        {
          context: 'create-borrow',
          targetTransactionKey: 'borrow:__candidate__',
        }
      );

      return await borrowedItemRepository.createBorrowedItem(
        borrowerId,
        itemType,
        finalItemName,
        amount,
        finalProductId,
        notes ? notes.trim() : null,
        normalizedBorrowedAt,
        validatedQuantity
      );
    });
  },

  async updateBorrowedItem(
    _id: string,
    _updates: {
      amount?: number;
      borrowedAt?: string;
      notes?: string | null;
      quantity?: number;
    }
  ): Promise<BorrowedItem> {
    throw new Error('Finalized borrowing transactions are read-only and cannot be edited.');
  },

  async getBorrowedItemsByBorrower(borrowerId: string): Promise<BorrowedItem[]> {
    const items = await borrowedItemRepository.getBorrowedItemsByBorrower(borrowerId);
    return [...items].sort((a, b) =>
      comparePHDatesDesc(a.borrowed_at, b.borrowed_at, a.created_at, b.created_at)
    );
  },

  async cancelBorrowedItem(_id: string, _cancellationReason?: string | null): Promise<void> {
    throw new Error('Finalized borrowing transactions are immutable and cannot be cancelled.');
  },

  async deleteBorrowedItem(_id: string): Promise<void> {
    throw new Error('Finalized borrowing transactions are immutable and cannot be deleted.');
  },

  async getCurrentBalance(borrowerId: string): Promise<number> {
    const items = await borrowedItemRepository.getBorrowedItemsByBorrower(borrowerId);
    const payments = await paymentRepository.getPaymentsByBorrower(borrowerId);

    const totalBorrowedScaled = items.reduce((sum, item) => sum + toExactScale(item.amount), 0);
    const totalPaymentsScaled = payments.reduce((sum, pay) => sum + toExactScale(pay.amount), 0);

    const balanceScaled = totalBorrowedScaled - totalPaymentsScaled;
    if (balanceScaled < 0) {
      throw new Error('Payments exceed total borrowed amount.');
    }
    return fromExactScale(balanceScaled);
  },

  /**
   * Builds the borrower's complete unified transaction history (all borrowings + payments,
   * including cancelled records), computes exact running balances chronologically from oldest
   * to newest using ONLY active non-cancelled transactions, and returns the entries in
   * reverse chronological order (newest first) for display.
   *
   * Cancelled records are preserved visibly in history with runningBalance = null and
   * never contribute to totals or running balances.
   */
  async getBorrowerTransactionHistory(
    borrowerId: string
  ): Promise<BorrowerTransactionHistoryResult> {
    const borrower = await borrowerRepository.getBorrowerById(borrowerId);
    if (!borrower) {
      throw new Error('Borrower could not be found.');
    }

    const [borrowedItems, payments] = await Promise.all([
      borrowedItemRepository.getAllBorrowedItemsByBorrowerIncludingCancelled(borrowerId),
      paymentRepository.getAllPaymentsByBorrowerIncludingCancelled(borrowerId),
    ]);

    const combined: Array<
      Omit<BorrowerTransaction, 'runningBalance' | 'hasNegativeBalanceWarning'>
    > = [
      ...borrowedItems.map((item) => {
        const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
        return {
          id: item.id,
          type: 'borrow' as const,
          transactionDate: item.borrowed_at,
          normalizedDate: tryToPHDateString(item.borrowed_at) ?? '',
          createdAt: item.created_at,
          amount: item.amount,
          itemType: item.item_type,
          itemName: item.item_name,
          quantity: item.item_type === 'product' ? qty : undefined,
          unitPrice:
            item.item_type === 'product'
              ? fromExactScale(Math.round(toExactScale(item.amount) / qty))
              : undefined,
          notes: item.notes,
          isCancelled: item.deleted_at !== null,
          cancelledAt: item.deleted_at ?? null,
          cancellationReason: item.cancellation_reason ?? null,
        };
      }),
      ...payments.map((payment) => ({
        id: payment.id,
        type: 'payment' as const,
        transactionDate: payment.payment_date,
        normalizedDate: tryToPHDateString(payment.payment_date) ?? '',
        createdAt: payment.created_at,
        amount: payment.amount,
        notes: payment.notes,
        isCancelled: payment.deleted_at !== null,
        cancelledAt: payment.deleted_at ?? null,
        cancellationReason: payment.cancellation_reason ?? null,
      })),
    ];

    // Sort oldest -> newest deterministically
    combined.sort(compareTransactionsChronological);

    let runningScaled = 0;
    let totalBorrowedScaled = 0;
    let totalPaymentsScaled = 0;
    let hasHistoricalInconsistency = false;

    const chronologicalWithBalances: BorrowerTransaction[] = combined.map((tx) => {
      if (tx.isCancelled) {
        return {
          ...tx,
          runningBalance: null,
          hasNegativeBalanceWarning: false,
        };
      }

      const amountScaled = toExactScale(tx.amount);
      if (tx.type === 'borrow') {
        totalBorrowedScaled += amountScaled;
        runningScaled += amountScaled;
      } else {
        totalPaymentsScaled += amountScaled;
        runningScaled -= amountScaled;
      }

      const isNegative = runningScaled < 0;
      if (isNegative) {
        hasHistoricalInconsistency = true;
      }

      return {
        ...tx,
        runningBalance: fromExactScale(runningScaled),
        hasNegativeBalanceWarning: isNegative,
      };
    });

    // Reverse chronological order (newest first) for display after running balances are finalized
    const transactions = [...chronologicalWithBalances].reverse();

    return {
      transactions,
      hasHistoricalInconsistency,
      finalBalance: fromExactScale(runningScaled),
      totalBorrowed: fromExactScale(totalBorrowedScaled),
      totalPayments: fromExactScale(totalPaymentsScaled),
    };
  },

  async getBorrowerSummary(borrowerId: string): Promise<BorrowerSummary> {
    const borrower = await borrowerRepository.getBorrowerById(borrowerId);
    if (!borrower) {
      throw new Error('Borrower could not be found.');
    }

    const rawItems = await borrowedItemRepository.getBorrowedItemsByBorrower(borrowerId);
    const rawPayments = await paymentRepository.getPaymentsByBorrower(borrowerId);
    const items = [...rawItems].sort((a, b) =>
      comparePHDatesDesc(a.borrowed_at, b.borrowed_at, a.created_at, b.created_at)
    );
    const payments = [...rawPayments].sort((a, b) =>
      comparePHDatesDesc(a.payment_date, b.payment_date, a.created_at, b.created_at)
    );

    const totalBorrowedScaled = items.reduce((sum, item) => sum + toExactScale(item.amount), 0);
    const totalPaymentsScaled = payments.reduce((sum, pay) => sum + toExactScale(pay.amount), 0);
    const currentBalanceScaled = totalBorrowedScaled - totalPaymentsScaled;

    if (currentBalanceScaled < 0) {
      throw new Error('Payments exceed total borrowed amount.');
    }

    const totalBorrowed = fromExactScale(totalBorrowedScaled);
    const totalPayments = fromExactScale(totalPaymentsScaled);
    const currentBalance = fromExactScale(currentBalanceScaled);

    const status = deriveBorrowerStatus(totalBorrowed, totalPayments, currentBalance);
    const mostRecentBorrowingDate = items.length > 0 ? items[0].borrowed_at : null;
    const mostRecentPaymentDate = payments.length > 0 ? payments[0].payment_date : null;

    let earliestBorrowingDate: string | null = null;
    for (const item of items) {
      const ymd = tryToPHDateString(item.borrowed_at);
      if (ymd && (earliestBorrowingDate === null || ymd < earliestBorrowingDate)) {
        earliestBorrowingDate = ymd;
      }
    }

    return {
      borrower,
      totalBorrowed,
      totalPayments,
      currentBalance,
      status,
      borrowedTransactionsCount: items.length,
      earliestBorrowingDate,
      mostRecentBorrowingDate,
      mostRecentPaymentDate,
    };
  },

  async getLedgerSummary(): Promise<LedgerSummaryItem[]> {
    const borrowers = await borrowerRepository.getAllBorrowers();
    const summaryList: LedgerSummaryItem[] = [];

    for (const b of borrowers) {
      const items = await borrowedItemRepository.getBorrowedItemsByBorrower(b.id);
      const payments = await paymentRepository.getPaymentsByBorrower(b.id);

      const totalBorrowedScaled = items.reduce((sum, item) => sum + toExactScale(item.amount), 0);
      const totalPaymentsScaled = payments.reduce((sum, pay) => sum + toExactScale(pay.amount), 0);
      const currentBalanceScaled = totalBorrowedScaled - totalPaymentsScaled;

      if (currentBalanceScaled < 0) {
        // Safe check per customer ledger records
        continue;
      }

      const totalBorrowed = fromExactScale(totalBorrowedScaled);
      const totalPayments = fromExactScale(totalPaymentsScaled);
      const currentBalance = fromExactScale(currentBalanceScaled);

      summaryList.push({
        id: b.id,
        name: b.name,
        contact_number: b.contact_number,
        address: b.address,
        notes: b.notes,
        totalBorrowed,
        totalPayments,
        currentBalance,
        status: deriveBorrowerStatus(totalBorrowed, totalPayments, currentBalance),
        created_at: b.created_at,
      });
    }

    return summaryList;
  },
};
