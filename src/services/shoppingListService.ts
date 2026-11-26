import { runInTransaction } from '../database';
import { shoppingListRepository } from '../repository/shoppingListRepository';
import { shoppingListItemRepository } from '../repository/shoppingListItemRepository';
import { productRepository } from '../repository/productRepository';
import { storeRepository } from '../repository/storeRepository';
import { categoryRepository } from '../repository/categoryRepository';
import { productService } from './productService';
import { ShoppingList, ShoppingListItem } from '../types/db';

export interface ShoppingListSummary {
  totalItems: number;
  purchasedItems: number;
  unpurchasedItems: number;
  shoppingDate: string;
  status: 'active' | 'completed';
}

export interface StoreShoppingItem {
  id: string; // ShoppingListItem ID
  productId: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  statusAtCreation: 'low' | 'out';
  purchased: boolean;
}

export interface StoreShoppingGroup {
  storeId: string | null;
  storeName: string;
  items: StoreShoppingItem[];
  totalCount: number;
  purchasedCount: number;
  unpurchasedCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export const shoppingListService = {
  activeListPromise: null as Promise<ShoppingList> | null,

  async getOrCreateActiveShoppingList(): Promise<ShoppingList> {
    if (this.activeListPromise) {
      return this.activeListPromise;
    }

    this.activeListPromise = (async () => {
      try {
        let activeList = await shoppingListRepository.getActiveShoppingList();
        if (!activeList) {
          const now = new Date();
          const year = now.getFullYear();
          const month = String(now.getMonth() + 1).padStart(2, '0');
          const day = String(now.getDate()).padStart(2, '0');
          const localDateStr = `${year}-${month}-${day}`;
          activeList = await shoppingListRepository.createShoppingList(localDateStr, 'active');
        }
        return activeList;
      } finally {
        this.activeListPromise = null;
      }
    })();

    return this.activeListPromise;
  },

  async createShoppingList(shoppingDate: string): Promise<ShoppingList> {
    if (!shoppingDate || !shoppingDate.trim()) {
      throw new Error('Invalid shopping date.');
    }

    // Check valid date format YYYY-MM-DD
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(shoppingDate)) {
      throw new Error('Invalid shopping date.');
    }

    // Check if an active list already exists
    const active = await shoppingListRepository.getActiveShoppingList();
    if (active) {
      throw new Error('An active shopping list already exists.');
    }

    return await shoppingListRepository.createShoppingList(shoppingDate, 'active');
  },

  async getActiveShoppingList(): Promise<ShoppingList | null> {
    return await shoppingListRepository.getActiveShoppingList();
  },

  async getShoppingListById(id: string): Promise<ShoppingList | null> {
    return await shoppingListRepository.getShoppingListById(id);
  },

  async getAllShoppingLists(): Promise<ShoppingList[]> {
    return await shoppingListRepository.getAllShoppingLists();
  },

  async addProductToShoppingList(productId: string): Promise<ShoppingListItem> {
    // 1. Validate product exists and is active
    const product = await productRepository.getProductById(productId);
    if (!product) {
      throw new Error('Product could not be found.');
    }

    // 2. Validate active shopping list exists (Auto-create if none exists)
    const activeList = await this.getOrCreateActiveShoppingList();

    // 3. Check if product is already on the shopping list
    const items = await shoppingListItemRepository.getItemsByShoppingList(activeList.id);
    const existingItem = items.find((item) => item.product_id === productId);
    if (existingItem) {
      return existingItem; // Prevent duplicate
    }

    // 4. Capture stock status at creation. Re-map 'high' to 'low' as requested.
    let statusAtCreation: 'low' | 'out' = 'low';
    if (product.stock_status === 'out') {
      statusAtCreation = 'out';
    }

    return await shoppingListItemRepository.createShoppingListItem(
      activeList.id,
      productId,
      statusAtCreation
    );
  },

  async removeProductFromShoppingList(productId: string): Promise<void> {
    const activeList = await shoppingListRepository.getActiveShoppingList();
    if (!activeList) {
      throw new Error('No active shopping list exists.');
    }

    const items = await shoppingListItemRepository.getItemsByShoppingList(activeList.id);
    const item = items.find((i) => i.product_id === productId);
    if (!item) {
      throw new Error('Shopping list item could not be found.');
    }

    await shoppingListItemRepository.deleteShoppingListItem(item.id);
  },

  async getShoppingListItems(shoppingListId: string): Promise<ShoppingListItem[]> {
    return await shoppingListItemRepository.getItemsByShoppingList(shoppingListId);
  },

  async markItemAsPurchased(itemId: string, purchased: boolean): Promise<void> {
    const item = await shoppingListItemRepository.getShoppingListItemById(itemId);
    if (!item) {
      throw new Error('Shopping list item could not be found.');
    }

    const list = await shoppingListRepository.getShoppingListById(item.shopping_list_id);
    if (!list) {
      throw new Error('Shopping list could not be found.');
    }

    if (list.status === 'completed') {
      throw new Error('Shopping list is already completed.');
    }

    await shoppingListItemRepository.markItemAsPurchased(itemId, purchased);
  },

  async completeShoppingList(shoppingListId: string): Promise<{ completed: boolean; unpurchasedCount: number }> {
    const list = await shoppingListRepository.getShoppingListById(shoppingListId);
    if (!list) {
      throw new Error('Shopping list could not be found.');
    }

    if (list.status === 'completed') {
      throw new Error('Shopping list is already completed.');
    }

    const items = await shoppingListItemRepository.getItemsByShoppingList(shoppingListId);
    const unpurchasedCount = items.filter((i) => i.purchased === 0).length;

    // Set list status to completed
    await shoppingListRepository.updateShoppingList(shoppingListId, { status: 'completed' });

    return {
      completed: true,
      unpurchasedCount
    };
  },

  /**
   * Completes shopping only for a specific store's items within an active list.
   * Replenishes each selected product to 'high' stock and marks those items purchased,
   * without modifying other stores' items or finalizing the overall shopping list.
   */
  async completeStoreItems(
    shoppingListId: string,
    itemIds: string[]
  ): Promise<{ completedCount: number }> {
    return await runInTransaction(async () => {
      const list = await shoppingListRepository.getShoppingListById(shoppingListId);
      if (!list) {
        throw new Error('Shopping list could not be found.');
      }

      if (list.status === 'completed') {
        throw new Error('Shopping list is already completed.');
      }

      const targetIdSet = new Set(itemIds);
      const listItems = await shoppingListItemRepository.getItemsByShoppingList(shoppingListId);
      const storeItems = listItems.filter((item) => targetIdSet.has(item.id));

      for (const item of storeItems) {
        await productService.updateStockStatus(item.product_id, 'high', true);
        if (item.purchased === 0) {
          await shoppingListItemRepository.markItemAsPurchased(item.id, true);
        }
      }

      return { completedCount: storeItems.length };
    });
  },

  /**
   * Finalizes the entire active shopping session atomically:
   * replenishes all products on the list to 'high', marks any remaining unchecked
   * items as purchased, and sets the shopping list status to 'completed'.
   */
  async finalizeShoppingSession(
    shoppingListId: string
  ): Promise<{ completed: boolean; unpurchasedCount: number }> {
    return await runInTransaction(async () => {
      const list = await shoppingListRepository.getShoppingListById(shoppingListId);
      if (!list) {
        throw new Error('Shopping list could not be found.');
      }

      if (list.status === 'completed') {
        throw new Error('Shopping list is already completed.');
      }

      const items = await shoppingListItemRepository.getItemsByShoppingList(shoppingListId);
      const unpurchasedCount = items.filter((i) => i.purchased === 0).length;

      for (const item of items) {
        await productService.updateStockStatus(item.product_id, 'high', true);
        if (item.purchased === 0) {
          await shoppingListItemRepository.markItemAsPurchased(item.id, true);
        }
      }

      await shoppingListRepository.updateShoppingList(shoppingListId, { status: 'completed' });

      return {
        completed: true,
        unpurchasedCount,
      };
    });
  },

  async getActiveShoppingListDependencyCount(productId: string): Promise<number> {
    return await shoppingListItemRepository.getActiveShoppingListDependencyCount(productId);
  },

  async getActiveShoppingListProductIds(): Promise<Set<string>> {
    const ids = await shoppingListItemRepository.getActiveShoppingListProductIds();
    return new Set(ids);
  },

  async isProductOnActiveShoppingList(productId: string): Promise<boolean> {
    const count = await this.getActiveShoppingListDependencyCount(productId);
    return count > 0;
  },

  async getShoppingListSummary(shoppingListId: string): Promise<ShoppingListSummary> {
    const list = await shoppingListRepository.getShoppingListById(shoppingListId);
    if (!list) {
      throw new Error('Shopping list could not be found.');
    }

    const items = await shoppingListItemRepository.getItemsByShoppingList(shoppingListId);
    const totalItems = items.length;
    const purchasedItems = items.filter((i) => i.purchased === 1).length;
    const unpurchasedItems = totalItems - purchasedItems;

    return {
      totalItems,
      purchasedItems,
      unpurchasedItems,
      shoppingDate: list.shopping_date,
      status: list.status
    };
  },

  async getStoreGroupedShoppingItems(shoppingListId: string): Promise<StoreShoppingGroup[]> {
    const [items, allProducts, allCategories, allStores] = await Promise.all([
      shoppingListItemRepository.getItemsByShoppingList(shoppingListId),
      productRepository.getAllProducts(),
      categoryRepository.getAllCategories(),
      storeRepository.getAllStores(),
    ]);

    const productMap = new Map(allProducts.map((p) => [p.id, p]));
    const categoryMap = new Map(allCategories.map((c) => [c.id, c.name]));
    const storeMap = new Map(allStores.map((s) => [s.id, s.name]));

    const groupMap = new Map<string, StoreShoppingGroup>();

    for (const item of items) {
      const product = productMap.get(item.product_id);
      const storeId = product?.store_id || null;
      const groupKey = storeId ?? '__unassigned__';

      let group = groupMap.get(groupKey);
      if (!group) {
        let storeName = 'No Assigned Store';
        if (storeId && storeMap.has(storeId)) {
          storeName = storeMap.get(storeId)!;
        }
        group = {
          storeId,
          storeName,
          items: [],
          totalCount: 0,
          purchasedCount: 0,
          unpurchasedCount: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
        };
        groupMap.set(groupKey, group);
      }

      const categoryName = (product?.category_id && categoryMap.get(product.category_id)) || 'Uncategorized';
      const isPurchased = item.purchased === 1;

      group.items.push({
        id: item.id,
        productId: item.product_id,
        productName: product?.name || 'Unknown Product',
        categoryId: product?.category_id || '',
        categoryName,
        statusAtCreation: item.status_at_creation,
        purchased: isPurchased,
      });

      group.totalCount += 1;
      if (isPurchased) {
        group.purchasedCount += 1;
      } else {
        group.unpurchasedCount += 1;
      }

      if (item.status_at_creation === 'out') {
        group.outOfStockCount += 1;
      } else {
        group.lowStockCount += 1;
      }
    }

    // Return groups: named stores first in alphabetical order, unassigned store last
    const groups = Array.from(groupMap.values());
    groups.sort((a, b) => {
      if (a.storeId === null) return 1;
      if (b.storeId === null) return -1;
      return a.storeName.localeCompare(b.storeName);
    });

    return groups;
  }
};
