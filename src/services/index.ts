export * from './categoryService';
export * from './storeService';
export * from './productService';
export * from './borrowerService';
export * from './paymentService';
export * from './dailySalesService';
export * from './shoppingListService';
export * from './dashboardService';
export * from './reportService';
export * from './backupService';
export * from './backupFileHelper';

export const syncService = {
  sync: async () => {
    console.log('Syncing data with server...');
  }
};
