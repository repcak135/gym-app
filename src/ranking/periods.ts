// Period helpers for the friends' ranking: the month list and the date labels (0.9.30).
import { S } from '../i18n';

/** The ranking launched in November 2026 (0.9.20); same value as RANK_FIRST_MONTH on the server. */
export const RANK_FIRST_MONTH = '2026-11';

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-12" shifted by `by` months. */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Every month from `first` to `last`, both included, oldest first ([] when first > last). */
export function monthsBetween(first: string, last: string): string[] {
  const out: string[] = [];
  for (let m = first; m <= last && out.length < 600; m = shiftMonth(m, 1)) out.push(m);
  return out;
}

/**
 * Months the picker offers: from the earliest month with ranking data (never before the ranking
 * started) up to the current month. Without data yet: only the current month.
 */
export function pickerMonths(firstMonth: string | null | undefined, current: string): string[] {
  const first = firstMonth && firstMonth > RANK_FIRST_MONTH ? firstMonth : RANK_FIRST_MONTH;
  if (!firstMonth || first > current) return [current];
  return monthsBetween(first, current);
}

/** Monday and Sunday (local dates) of the ISO week that contains `t`. */
export function weekDays(t: number): [Date, Date] {
  const d = new Date(t);
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7), 12);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6, 12);
  return [mon, sun];
}

/** "Grudzień 2026" from "2026-12". */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const name = S.history.dates.months[m - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}
