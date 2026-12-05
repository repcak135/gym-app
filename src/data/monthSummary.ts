// Monthly summary (0.9.34): "Listopad w skrócie" on Start (days 1–7), the detail screen, the
// archive in Statystyki and the share image. Pure functions; months are local-time calendar months.
import { workoutDurationSec } from './history';
import { epley1RM } from './progression';
import { workingSets } from './records';
import { metricSeries } from './body';
import { isFinished } from './workouts';
import type { BodyEntry, Workout, WorkoutSet } from './types';

/** Start shows the card for the previous month on these days of the month. */
export const MONTH_CARD_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-11" for a local time. */
export function monthKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function isMonthKey(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

/** Local midnight on the 1st of the month and of the next month (exclusive end). */
export function monthBounds(month: string): { start: number; end: number } {
  const [y, m] = month.split('-').map(Number);
  return { start: new Date(y, m - 1, 1).getTime(), end: new Date(y, m, 1).getTime() };
}

export function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return monthKey(new Date(y, m - 2, 1).getTime());
}

/** The month the Start card is about today, or null outside days 1–7. */
export function cardMonth(now: number): string | null {
  const d = new Date(now);
  if (d.getDate() > MONTH_CARD_DAYS) return null;
  return prevMonth(monthKey(now));
}

export interface MonthRecord {
  exerciseId: string;
  weight: number;
  reps: number;
  /** 'weight' = heavier than ever before; 'e1rm' = same or lighter weight, but more reps than ever for its strength. */
  kind: 'weight' | 'e1rm';
}

export interface MonthSummary {
  month: string;
  workouts: number;
  prevWorkouts: number;
  /** Sum of weight × reps over completed working sets (kg). */
  volumeKg: number;
  workingSets: number;
  /** Training time of workouts recorded in the app (imported ones have no time). */
  totalSec: number;
  /** Exercises that beat their best from before the month (needs history before it). */
  records: MonthRecord[];
  /** Exercise done in the most workouts (ties: more sets). */
  topExercise?: { exerciseId: string; workouts: number; sets: number };
  /** First and last body weight of the month; only with ≥ 2 weigh-ins in it. */
  bodyWeight?: { from: number; to: number; change: number };
}

const finishedIn = (workouts: Workout[], start: number, end: number) =>
  workouts.filter((w) => isFinished(w) && w.startedAt >= start && w.startedAt < end);

export function computeMonthSummary(input: { workouts: Workout[]; sets: WorkoutSet[]; body?: BodyEntry[] }, month: string): MonthSummary {
  const { start, end } = monthBounds(month);
  const inMonth = finishedIn(input.workouts, start, end);
  const prev = monthBounds(prevMonth(month));
  const ids = new Set(inMonth.map((w) => w.id));
  const before = new Set(input.workouts.filter((w) => isFinished(w) && w.startedAt < start).map((w) => w.id));

  let volume = 0;
  let setCount = 0;
  const perExercise = new Map<string, { workouts: Set<string>; sets: number }>();
  // Bests per exercise: before the month, and inside it.
  type Best = { weight: number; e1rm: number };
  const bestBefore = new Map<string, Best>();
  const bestIn = new Map<string, { maxW: { weight: number; reps: number }; maxE: { weight: number; reps: number; e1rm: number } }>();

  const work = workingSets(input.sets);
  for (const s of work) {
    if (before.has(s.workoutId)) {
      const b = bestBefore.get(s.exerciseId) ?? { weight: 0, e1rm: 0 };
      b.weight = Math.max(b.weight, s.weight);
      b.e1rm = Math.max(b.e1rm, epley1RM(s.weight, s.reps));
      bestBefore.set(s.exerciseId, b);
      continue;
    }
    if (!ids.has(s.workoutId)) continue;
    volume += s.weight * s.reps;
    setCount++;
    const ex = perExercise.get(s.exerciseId) ?? { workouts: new Set<string>(), sets: 0 };
    ex.workouts.add(s.workoutId);
    ex.sets++;
    perExercise.set(s.exerciseId, ex);
    const e = epley1RM(s.weight, s.reps);
    const cur = bestIn.get(s.exerciseId);
    if (!cur) bestIn.set(s.exerciseId, { maxW: { weight: s.weight, reps: s.reps }, maxE: { weight: s.weight, reps: s.reps, e1rm: e } });
    else {
      if (s.weight > cur.maxW.weight || (s.weight === cur.maxW.weight && s.reps > cur.maxW.reps)) cur.maxW = { weight: s.weight, reps: s.reps };
      if (e > cur.maxE.e1rm) cur.maxE = { weight: s.weight, reps: s.reps, e1rm: e };
    }
  }

  const records: MonthRecord[] = [];
  for (const [exerciseId, inM] of bestIn) {
    const b = bestBefore.get(exerciseId);
    if (!b || inM.maxW.weight <= 0) continue; // first time or bodyweight only: nothing to beat
    if (inM.maxW.weight > b.weight) records.push({ exerciseId, weight: inM.maxW.weight, reps: inM.maxW.reps, kind: 'weight' });
    else if (inM.maxE.e1rm > b.e1rm) records.push({ exerciseId, weight: inM.maxE.weight, reps: inM.maxE.reps, kind: 'e1rm' });
  }
  records.sort((a, b) => b.weight - a.weight);

  let top: MonthSummary['topExercise'];
  for (const [exerciseId, v] of perExercise) {
    const cand = { exerciseId, workouts: v.workouts.size, sets: v.sets };
    if (!top || cand.workouts > top.workouts || (cand.workouts === top.workouts && cand.sets > top.sets)) top = cand;
  }

  let totalSec = 0;
  for (const w of inMonth) totalSec += workoutDurationSec(w) ?? 0;

  let bodyWeight: MonthSummary['bodyWeight'];
  const weights = metricSeries(input.body ?? [], 'weight').filter((p) => p.at >= start && p.at < end);
  if (weights.length >= 2) {
    const from = weights[0].value;
    const to = weights[weights.length - 1].value;
    bodyWeight = { from, to, change: Math.round((to - from) * 10) / 10 };
  }

  return {
    month,
    workouts: inMonth.length,
    prevWorkouts: finishedIn(input.workouts, prev.start, prev.end).length,
    volumeKg: Math.round(volume),
    workingSets: setCount,
    totalSec,
    records,
    topExercise: top,
    bodyWeight,
  };
}

/** Months before the current one that have a finished workout, newest first, with their counts. */
export function archiveMonths(workouts: Workout[], now: number): { month: string; workouts: number }[] {
  const current = monthKey(now);
  const counts = new Map<string, number>();
  for (const w of workouts) {
    if (!isFinished(w)) continue;
    const m = monthKey(w.startedAt);
    if (m < current) counts.set(m, (counts.get(m) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([month, n]) => ({ month, workouts: n }));
}

/** Start card: the previous month on days 1–7, if it had a workout and was not dismissed on this phone. */
export function shouldShowMonthCard(workouts: Workout[], now: number, dismissed: string | undefined): string | null {
  const month = cardMonth(now);
  if (!month || dismissed === month) return null;
  const { start, end } = monthBounds(month);
  return finishedIn(workouts, start, end).length > 0 ? month : null;
}
