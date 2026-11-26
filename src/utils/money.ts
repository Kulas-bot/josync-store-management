/**
 * Whole-peso monetary validation utilities for JoSync.
 *
 * New borrowing and payment transactions accept positive whole-peso amounts only.
 * Existing legacy decimal records in SQLite are preserved as-is without silent rounding.
 */

const WHOLE_NUMBER_REGEX = /^\d+$/;

export interface WholePesoParseResult {
  valid: boolean;
  value: number | null;
  error?: string;
}

/**
 * Sanitizes raw text input while preserving decimal points and minus signs
 * so invalid inputs (like "12.50" or "-5") are clearly caught and reported
 * rather than silently turned into wrong numbers (like "1250").
 */
export function sanitizeMonetaryInput(raw: string): string {
  return raw.replace(/[^0-9.\-]/g, '');
}

/**
 * Parses and validates a string entered by the user as a positive whole-peso integer.
 */
export function parseWholePesoInput(raw: string, label: string = 'Amount'): WholePesoParseResult {
  const trimmed = (raw ?? '').trim();

  if (!trimmed) {
    return {
      valid: false,
      value: null,
      error: `Please enter a ${label.toLowerCase()}.`,
    };
  }

  if (trimmed.startsWith('-')) {
    return {
      valid: false,
      value: null,
      error: `${label} cannot be negative.`,
    };
  }

  if (trimmed.includes('.')) {
    return {
      valid: false,
      value: null,
      error: 'Please enter a whole peso amount without decimals.',
    };
  }

  if (!WHOLE_NUMBER_REGEX.test(trimmed)) {
    return {
      valid: false,
      value: null,
      error: `Please enter a valid whole peso ${label.toLowerCase()}.`,
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return {
      valid: false,
      value: null,
      error: `${label} is too large.`,
    };
  }

  if (parsed <= 0) {
    return {
      valid: false,
      value: null,
      error: `${label} must be greater than zero.`,
    };
  }

  return {
    valid: true,
    value: parsed,
  };
}

/**
 * Validates a numeric amount at the service layer as a positive whole-peso integer.
 * Throws a clear English Error on invalid input.
 */
export function validateWholePesoAmount(amount: number, label: string = 'Amount'): number {
  if (amount === undefined || amount === null) {
    throw new Error(`${label} is required.`);
  }

  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new Error(`${label} must be a valid number.`);
  }

  if (amount <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }

  if (!Number.isInteger(amount)) {
    throw new Error(`${label} must be a whole peso amount without decimals.`);
  }

  if (!Number.isSafeInteger(amount)) {
    throw new Error(`${label} is too large.`);
  }

  return amount;
}

/**
 * Validates a product borrowing quantity as a positive whole number >= 1.
 */
export function validatePositiveIntegerQuantity(quantity: number): number {
  if (
    typeof quantity !== 'number' ||
    !Number.isFinite(quantity) ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    !Number.isSafeInteger(quantity)
  ) {
    throw new Error('Quantity must be a whole number starting from 1.');
  }

  return quantity;
}

/**
 * Returns true if the given number has a fractional (decimal) component.
 */
export function hasDecimalFraction(amount: number): boolean {
  return Number.isFinite(amount) && !Number.isInteger(amount);
}
