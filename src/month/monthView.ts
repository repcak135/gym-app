// Loading and formatting shared by the Start card, the detail screen and the share image (0.9.34).
import { S, locale } from '../i18n';
import { db } from '../data/db';
import { computeMonthSummary, type MonthSummary } from '../data/monthSummary';

export interface MonthView {
  summary: MonthSummary;
  /** Exercise names for the records and the top exercise. */
  names: Map<string, string>;
}

export async function loadMonthView(month: string): Promise<MonthView> {
  const [workouts, sets, body] = await Promise.all([db.workouts.toArray(), db.sets.toArray(), db.body.toArray()]);
  const summary = computeMonthSummary({ workouts, sets, body }, month);
  const ids = [...new Set([...summary.records.map((r) => r.exerciseId), ...(summary.topExercise ? [summary.topExercise.exerciseId] : [])])];
  const exercises = await db.exercises.bulkGet(ids);
  const names = new Map(ids.map((id, i) => [id, exercises[i]?.name ?? S.history.start.unknownExercise]));
  return { summary, names };
}

/** "listopad" / "November" */
export function monthName(month: string): string {
  return S.history.dates.months[Number(month.slice(5, 7)) - 1];
}

/** "Listopad 2026" */
export function monthTitle(month: string): string {
  const n = monthName(month);
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${month.slice(0, 4)}`;
}

export function fmtNumber(n: number): string {
  return n.toLocaleString(locale(), { maximumFractionDigits: 1 });
}

export function fmtKg(n: number): string {
  return `${fmtNumber(n)} kg`;
}

/** 7260 s → "2 h 1 min" */
export function fmtTime(sec: number): string {
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function compareText(s: MonthSummary): string {
  const diff = s.workouts - s.prevWorkouts;
  return diff > 0 ? S.history.month.more(diff) : diff < 0 ? S.history.month.fewer(-diff) : S.history.month.same;
}

export function weightChange(change: number): string {
  const r = Math.round(change * 10) / 10;
  const sign = r > 0 ? '+' : r < 0 ? '−' : '±';
  return `${sign}${fmtNumber(Math.abs(r))} kg`;
}
