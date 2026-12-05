import { describe, expect, it } from 'vitest';
import { archiveMonths, cardMonth, computeMonthSummary, isMonthKey, monthBounds, monthKey, prevMonth, shouldShowMonthCard } from './monthSummary';
import type { BodyEntry, Workout, WorkoutSet } from './types';

const d = (y: number, m: number, day: number, h = 12, min = 0) => new Date(y, m - 1, day, h, min).getTime();

let n = 0;
function workout(at: number, opts: Partial<Workout> = {}): Workout {
  return { id: `w${++n}`, name: 'T', startedAt: at, endedAt: at + 3600_000, source: 'app', ...opts };
}
function set(w: Workout, exerciseId: string, weight: number, reps: number, extra: Partial<WorkoutSet> = {}): WorkoutSet {
  return { id: `s${++n}`, workoutId: w.id, exerciseId, exerciseOrder: 0, setOrder: 0, weight, reps, warmup: false, completedAt: w.startedAt + 60_000, ...extra };
}
const body = (date: string, weightKg?: number): BodyEntry => ({ id: date, date, weightKg, measurements: {} });

describe('month keys and bounds (local time)', () => {
  it('monthKey, prevMonth across the year, validation', () => {
    expect(monthKey(d(2026, 11, 30, 23, 59))).toBe('2026-11');
    expect(monthKey(d(2026, 12, 1, 0, 0))).toBe('2026-12');
    expect(prevMonth('2027-01')).toBe('2026-12');
    expect(prevMonth('2026-03')).toBe('2026-02');
    expect(isMonthKey('2026-11')).toBe(true);
    expect(isMonthKey('2026-13')).toBe(false);
    expect(isMonthKey('x')).toBe(false);
  });

  it('bounds are local midnights (DST month included)', () => {
    const b = monthBounds('2026-10');
    expect(b.start).toBe(new Date(2026, 9, 1).getTime());
    expect(b.end).toBe(new Date(2026, 10, 1).getTime());
    expect(new Date(b.end).getHours()).toBe(0);
  });

  it('card month only on days 1–7', () => {
    expect(cardMonth(d(2026, 12, 1, 0, 5))).toBe('2026-11');
    expect(cardMonth(d(2026, 12, 7, 23))).toBe('2026-11');
    expect(cardMonth(d(2026, 12, 8, 0, 1))).toBeNull();
    expect(cardMonth(d(2027, 1, 3))).toBe('2026-12');
  });
});

describe('computeMonthSummary', () => {
  it('counts workouts, volume, time, top exercise and compares with the month before', () => {
    const oct = workout(d(2026, 10, 20));
    const late = workout(d(2026, 11, 30, 23, 30)); // still November in local time
    const a = workout(d(2026, 11, 1, 0, 10));
    const imported = workout(d(2026, 11, 15), { source: 'import', endedAt: undefined });
    const live = workout(d(2026, 11, 20), { endedAt: undefined }); // not finished: not counted
    const dec = workout(d(2026, 12, 1, 0, 0));
    const sets = [
      set(oct, 'squat', 100, 5),
      set(a, 'squat', 100, 5),
      set(a, 'squat', 100, 5, { warmup: true }), // warm-up: not counted
      set(a, 'squat', 100, 5, { completedAt: undefined }), // not done
      set(late, 'squat', 105, 5),
      set(late, 'bench', 60, 8),
      set(imported, 'bench', 60, 8),
      set(imported, 'bench', 60, 8),
      set(live, 'squat', 200, 5),
      set(dec, 'squat', 200, 5),
    ];
    const s = computeMonthSummary({ workouts: [oct, late, a, imported, live, dec], sets }, '2026-11');
    expect(s.workouts).toBe(3);
    expect(s.prevWorkouts).toBe(1);
    expect(s.volumeKg).toBe(100 * 5 + 105 * 5 + 60 * 8 * 3);
    expect(s.workingSets).toBe(5);
    expect(s.totalSec).toBe(2 * 3600); // imported workout has no time
    // squat in 2 workouts / 2 sets, bench in 2 workouts / 3 sets → bench
    expect(s.topExercise).toEqual({ exerciseId: 'bench', workouts: 2, sets: 3 });
  });

  it('records: heavier weight or better estimated max than before the month; first time is not a record', () => {
    const before = workout(d(2026, 9, 10));
    const nov1 = workout(d(2026, 11, 3));
    const nov2 = workout(d(2026, 11, 10));
    const sets = [
      set(before, 'squat', 100, 5),
      set(before, 'bench', 80, 5),
      set(before, 'row', 70, 8),
      set(before, 'pullup', 0, 10),
      set(nov1, 'squat', 102.5, 3), // heavier → weight record
      set(nov2, 'squat', 100, 6),
      set(nov1, 'bench', 80, 7), // same weight, more reps → e1rm record
      set(nov1, 'row', 70, 8), // equal: no record
      set(nov1, 'pullup', 0, 15), // bodyweight only: no record
      set(nov1, 'curl', 20, 10), // first time: no record
    ];
    const s = computeMonthSummary({ workouts: [before, nov1, nov2], sets }, '2026-11');
    expect(s.records).toEqual([
      { exerciseId: 'squat', weight: 102.5, reps: 3, kind: 'weight' },
      { exerciseId: 'bench', weight: 80, reps: 7, kind: 'e1rm' },
    ]);
  });

  it('body weight change only with two weigh-ins in the month', () => {
    const w = workout(d(2026, 11, 5));
    const one = computeMonthSummary({ workouts: [w], sets: [], body: [body('2026-10-30', 80), body('2026-11-02', 81)] }, '2026-11');
    expect(one.bodyWeight).toBeUndefined();
    const two = computeMonthSummary(
      { workouts: [w], sets: [], body: [body('2026-11-28', 79.4), body('2026-11-01', 81), body('2026-11-15'), body('2026-12-01', 70)] },
      '2026-11',
    );
    expect(two.bodyWeight).toEqual({ from: 81, to: 79.4, change: -1.6 });
  });

  it('an empty month', () => {
    const s = computeMonthSummary({ workouts: [], sets: [] }, '2026-11');
    expect(s).toMatchObject({ workouts: 0, prevWorkouts: 0, volumeKg: 0, totalSec: 0, records: [] });
    expect(s.topExercise).toBeUndefined();
  });
});

describe('archive and Start card', () => {
  const ws = [workout(d(2026, 9, 5)), workout(d(2026, 11, 2)), workout(d(2026, 11, 30, 23, 50)), workout(d(2026, 12, 2)), workout(d(2026, 8, 1), { endedAt: undefined })];

  it('lists past months with workouts, newest first, without the current month', () => {
    expect(archiveMonths(ws, d(2026, 12, 5))).toEqual([
      { month: '2026-11', workouts: 2 },
      { month: '2026-09', workouts: 1 },
    ]);
  });

  it('card: days 1–7, month with a workout, not dismissed', () => {
    expect(shouldShowMonthCard(ws, d(2026, 12, 5), undefined)).toBe('2026-11');
    expect(shouldShowMonthCard(ws, d(2026, 12, 5), '2026-11')).toBeNull();
    expect(shouldShowMonthCard(ws, d(2026, 12, 5), '2026-10')).toBe('2026-11');
    expect(shouldShowMonthCard(ws, d(2026, 12, 8), undefined)).toBeNull();
    expect(shouldShowMonthCard(ws, d(2026, 11, 3), undefined)).toBeNull(); // October had none
  });
});
