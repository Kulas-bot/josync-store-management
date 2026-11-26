/**
 * Philippine local time (UTC+8, Asia/Manila — no DST) date utilities.
 *
 * Ensures calendar dates are interpreted, validated, compared, and formatted
 * consistently in Philippine time regardless of device timezone, while remaining
 * backward-compatible with legacy full ISO UTC timestamps stored in SQLite.
 */

const PH_OFFSET_MS = 8 * 60 * 60 * 1000;
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const LONG_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface CalendarDateParts {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  day: number; // 1-31
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidYMD(year: number, monthIndex: number, day: number): boolean {
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, monthIndex, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === monthIndex &&
    check.getUTCDate() === day
  );
}

/**
 * Formats an instant (Date) as a YYYY-MM-DD calendar date in Philippine Time (UTC+8).
 */
export function formatInstantToPHDateString(date: Date): string {
  if (isNaN(date.getTime())) {
    throw new Error('Invalid date.');
  }
  const phShifted = new Date(date.getTime() + PH_OFFSET_MS);
  const year = phShifted.getUTCFullYear();
  const month = phShifted.getUTCMonth() + 1;
  const day = phShifted.getUTCDate();
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Returns today's calendar date in Philippine Time (UTC+8) as YYYY-MM-DD.
 */
export function getTodayPHDateString(now: Date = new Date()): string {
  return formatInstantToPHDateString(now);
}

/**
 * Formats a Date returned by DateTimePicker (which represents a user-selected local calendar date)
 * into YYYY-MM-DD without UTC rollover shifts.
 */
export function formatPickerDateToYMD(date: Date): string {
  if (isNaN(date.getTime())) {
    throw new Error('Invalid date.');
  }
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Normalizes either a YYYY-MM-DD date string, a legacy ISO timestamp string,
 * or a Date object into a Philippine Time YYYY-MM-DD string.
 */
export function toPHDateString(value: string | Date): string {
  if (value instanceof Date) {
    return formatInstantToPHDateString(value);
  }

  const trimmed = (value ?? '').trim();
  if (!trimmed) {
    throw new Error('Date is required.');
  }

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const monthIndex = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    if (!isValidYMD(year, monthIndex, day)) {
      throw new Error('Invalid date.');
    }
    return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
  }

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) {
    throw new Error('Invalid date.');
  }

  return formatInstantToPHDateString(parsed);
}

/**
 * Safe variant of toPHDateString that returns null instead of throwing on invalid input.
 */
export function tryToPHDateString(value?: string | Date | null): string | null {
  if (!value) {
    return null;
  }
  try {
    return toPHDateString(value);
  } catch {
    return null;
  }
}

/**
 * Extracts year, 0-indexed month, and day in Philippine Time from a date string or Date.
 */
export function parsePHDateToParts(value: string | Date): CalendarDateParts | null {
  const ymd = tryToPHDateString(value);
  if (!ymd) {
    return null;
  }
  const [y, m, d] = ymd.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

/**
 * Converts a YYYY-MM-DD string to a local-noon Date object safe for DateTimePicker.
 */
export function phDateStringToPickerDate(ymd: string): Date {
  const parts = parsePHDateToParts(ymd);
  if (!parts) {
    return new Date();
  }
  return new Date(parts.year, parts.month, parts.day, 12, 0, 0, 0);
}

/**
 * Returns true if the given date (YYYY-MM-DD, ISO timestamp, or Date) is strictly
 * after today's Philippine calendar date.
 */
export function isFuturePHDate(value: string | Date, now: Date = new Date()): boolean {
  const targetYMD = toPHDateString(value);
  const todayYMD = getTodayPHDateString(now);
  return targetYMD > todayYMD;
}

/**
 * Formats a YYYY-MM-DD or legacy ISO timestamp into a clean human-readable date
 * in Philippine Time (e.g., "Nov 25, 2026" or "November 25, 2026").
 */
export function formatDisplayDate(
  value?: string | Date | null,
  style: 'short' | 'long' = 'short'
): string {
  if (!value) {
    return '';
  }
  const parts = parsePHDateToParts(value);
  if (!parts) {
    return String(value);
  }
  const months = style === 'long' ? LONG_MONTHS : SHORT_MONTHS;
  return `${months[parts.month]} ${parts.day}, ${parts.year}`;
}

/**
 * Compares two transaction records descending by their Philippine calendar date,
 * falling back to created_at descending for records on the same day.
 */
export function comparePHDatesDesc(
  dateA: string,
  dateB: string,
  createdAtA?: string,
  createdAtB?: string
): number {
  const normA = tryToPHDateString(dateA) ?? '';
  const normB = tryToPHDateString(dateB) ?? '';
  if (normA !== normB) {
    return normB.localeCompare(normA);
  }
  if (createdAtA && createdAtB && createdAtA !== createdAtB) {
    return createdAtB.localeCompare(createdAtA);
  }
  return dateB.localeCompare(dateA);
}
