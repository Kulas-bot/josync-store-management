import { productService } from './productService';
import { borrowerService } from './borrowerService';
import { dailySalesService } from './dailySalesService';
import { shoppingListService } from './shoppingListService';
import { paymentRepository } from '../repository/paymentRepository';
import { borrowedItemRepository } from '../repository/borrowedItemRepository';
import { dailySalesRepository } from '../repository/dailySalesRepository';
import { borrowerRepository } from '../repository/borrowerRepository';
import { getTodayPHDateString, tryToPHDateString } from '../utils/date';

export interface DashboardInventorySummary {
  highCount: number;
  lowCount: number;
  outCount: number;
  totalCount: number;
}

export interface DashboardBorrowerSummary {
  totalActive: number;
  withBalanceCount: number;
  paidCount: number;
  totalOwed: number;
}

export interface RecentActivityItem {
  id: string;
  type: 'payment' | 'borrowed' | 'sale' | 'shopping_list';
  title: string;
  subtitle: string;
  value: string;
  date: string;
  rawDate: string;
}

export interface DashboardSummary {
  todaySales: number;
  inventorySummary: DashboardInventorySummary;
  borrowerSummary: DashboardBorrowerSummary;
  paymentsTodayAmount: number;
  paymentsTodayCount: number;
  recentActivities: RecentActivityItem[];
}

export interface DashboardOverview {
  todaySales: number;
  totalOwed: number;
  lowStockCount: number;
  outOfStockCount: number;
  pendingShoppingItems: number;
  pendingShoppingStores: number;
}

export const dashboardService = {
  async getDashboardTodaySales(): Promise<number> {
    const today = await dailySalesService.getTodaySales();
    return today ? today.total_amount : 0;
  },

  async getDashboardInventorySummary(): Promise<DashboardInventorySummary> {
    const products = await productService.getAllProducts();
    let highCount = 0;
    let lowCount = 0;
    let outCount = 0;

    for (const p of products) {
      if (p.stock_status === 'high') {
        highCount++;
      } else if (p.stock_status === 'low') {
        lowCount++;
      } else if (p.stock_status === 'out') {
        outCount++;
      }
    }

    return {
      highCount,
      lowCount,
      outCount,
      totalCount: products.length
    };
  },

  async getDashboardBorrowerSummary(): Promise<DashboardBorrowerSummary> {
    const ledger = await borrowerService.getLedgerSummary();
    let withBalanceCount = 0;
    let paidCount = 0;
    let totalOwed = 0;

    for (const item of ledger) {
      if (item.currentBalance > 0) {
        withBalanceCount++;
        totalOwed += item.currentBalance;
      } else if (item.status === 'PAID') {
        paidCount++;
      }
    }

    return {
      totalActive: ledger.length,
      withBalanceCount,
      paidCount,
      totalOwed
    };
  },

  async getTodayPayments(): Promise<{ amount: number; count: number }> {
    const todayStr = getTodayPHDateString();
    const allPayments = await paymentRepository.getAllPayments();
    
    let amount = 0;
    let count = 0;

    for (const p of allPayments) {
      if (tryToPHDateString(p.payment_date) === todayStr) {
        amount += p.amount;
        count++;
      }
    }

    return { amount, count };
  },

  async getRecentActivities(): Promise<RecentActivityItem[]> {
    const activities: RecentActivityItem[] = [];

    // 1. Fetch recent payments
    const payments = await paymentRepository.getAllPayments();
    const recentPayments = payments.slice(0, 5);
    for (const p of recentPayments) {
      const borrower = await borrowerRepository.getBorrowerById(p.borrower_id);
      activities.push({
        id: p.id,
        type: 'payment',
        title: borrower ? borrower.name : 'Borrower',
        subtitle: p.notes || 'Recorded payment',
        value: `₱${p.amount.toFixed(2)}`,
        date: p.payment_date,
        rawDate: p.created_at
      });
    }

    // 2. Fetch recent borrowed items
    const borrowedItems = await borrowedItemRepository.getAllBorrowedItems();
    const recentBorrowed = borrowedItems.slice(0, 5);
    for (const b of recentBorrowed) {
      const borrower = await borrowerRepository.getBorrowerById(b.borrower_id);
      activities.push({
        id: b.id,
        type: 'borrowed',
        title: borrower ? borrower.name : 'Borrower',
        subtitle: `Borrowed: ${b.item_name}`,
        value: `₱${b.amount.toFixed(2)}`,
        date: b.borrowed_at,
        rawDate: b.created_at
      });
    }

    // 3. Fetch recent daily sales
    const sales = await dailySalesRepository.getAllDailySales();
    const recentSales = sales.slice(0, 5);
    for (const s of recentSales) {
      activities.push({
        id: s.id,
        type: 'sale',
        title: 'Daily Sales',
        subtitle: s.notes || 'Total sales',
        value: `₱${s.total_amount.toFixed(2)}`,
        date: s.sales_date,
        rawDate: s.created_at
      });
    }

    // 4. Fetch recent shopping lists
    const shoppingLists = await shoppingListService.getAllShoppingLists();
    const recentLists = shoppingLists.slice(0, 3);
    for (const list of recentLists) {
      const summary = await shoppingListService.getShoppingListSummary(list.id);
      activities.push({
        id: list.id,
        type: 'shopping_list',
        title: 'Shopping List',
        subtitle: list.status === 'active' ? 'Shopping in progress' : 'Shopping completed',
        value: `${summary.unpurchasedItems} left`,
        date: list.shopping_date,
        rawDate: list.created_at
      });
    }

    // Sort all activities newest first by rawDate
    activities.sort((a, b) => b.rawDate.localeCompare(a.rawDate));

    return activities.slice(0, 10);
  },

  async getPendingShoppingSummary(): Promise<{
    pendingItems: number;
    pendingStores: number;
  }> {
    const activeList = await shoppingListService.getActiveShoppingList();
    if (!activeList) {
      return { pendingItems: 0, pendingStores: 0 };
    }

    const groups = await shoppingListService.getStoreGroupedShoppingItems(activeList.id);
    let pendingItems = 0;
    let pendingStores = 0;

    for (const group of groups) {
      if (group.unpurchasedCount > 0) {
        pendingItems += group.unpurchasedCount;
        pendingStores += 1;
      }
    }

    return { pendingItems, pendingStores };
  },

  async getPendingShoppingListCount(): Promise<number> {
    const summary = await this.getPendingShoppingSummary();
    return summary.pendingItems;
  },

  async getDashboardOverview(): Promise<DashboardOverview> {
    const todaySales = await this.getDashboardTodaySales();
    const borrowerSummary = await this.getDashboardBorrowerSummary();
    const inventorySummary = await this.getDashboardInventorySummary();
    const shoppingSummary = await this.getPendingShoppingSummary();

    return {
      todaySales,
      totalOwed: borrowerSummary.totalOwed,
      lowStockCount: inventorySummary.lowCount,
      outOfStockCount: inventorySummary.outCount,
      pendingShoppingItems: shoppingSummary.pendingItems,
      pendingShoppingStores: shoppingSummary.pendingStores,
    };
  },

  async getDashboardSummary(): Promise<DashboardSummary> {
    const todaySales = await this.getDashboardTodaySales();
    const inventorySummary = await this.getDashboardInventorySummary();
    const borrowerSummary = await this.getDashboardBorrowerSummary();
    const todayPayments = await this.getTodayPayments();
    const recentActivities = await this.getRecentActivities();

    return {
      todaySales,
      inventorySummary,
      borrowerSummary,
      paymentsTodayAmount: todayPayments.amount,
      paymentsTodayCount: todayPayments.count,
      recentActivities
    };
  }
};
