// Utility/helper functions
export const formatCurrency = (amount: number): string => {
  return `₱${amount.toFixed(2)}`;
};

export * from './date';
export * from './money';
