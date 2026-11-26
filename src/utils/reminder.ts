/**
 * Generates a polite payment reminder message for a borrower.
 * 
 * @param borrowerName The name of the borrower.
 * @param currentBalance The current outstanding debt balance.
 * @returns The formatted message string.
 */
export function generatePaymentReminder(borrowerName: string, currentBalance: number): string {
  const formattedBalance = currentBalance.toFixed(2);
  return `Hi ${borrowerName}, this is a friendly reminder of your current balance of ₱${formattedBalance}. Thank you!`;
}
