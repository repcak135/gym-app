import { describe, expect, it } from 'vitest';
import { monthLabel, monthsBetween, pickerMonths, shiftMonth, weekDays } from './periods';
import { computeScores } from './scores';
import pl from '../i18n/pl/data';
import en from '../i18n/en/data';
import type { Workout } from '../data/types';

describe('ranking periods (0.9.30)', () => {
  it('shifts months across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthsBetween('2026-12', '2026-11')).toEqual([]);
  });

  it('the picker lists months from the first month with data up to now, never before the ranking', () => {
    expect(pickerMonths(null, '2026-12')).toEqual(['2026-12']);
    expect(pickerMonths('2026-11', '2026-12')).toEqual(['2026-11', '2026-12']);
    expect(pickerMonths('2026-01', '2026-12')).toEqual(['2026-11', '2026-12']); // nothing before November 2026
    expect(pickerMonths('2027-02', '2027-03')).toEqual(['2027-02', '2027-03']);
  });

  it('labels: the owner case, week 30.11–6.12 and Grudzień 2026', () => {
    const [mon, sun] = weekDays(new Date(2026, 11, 5, 18).getTime()); // Saturday 5.12.2026
    expect([mon.getDate(), mon.getMonth() + 1, sun.getDate(), sun.getMonth() + 1]).toEqual([30, 11, 6, 12]);
    expect(pl.ranking.weekRange(mon, sun)).toBe('30.11 – 6.12 (pon.–niedz.)');
    expect(en.ranking.weekRange(mon, sun)).toBe('Nov 30 – Dec 6 (Mon–Sun)');
    expect(monthLabel('2026-12')).toBe('Grudzień 2026');
    expect(monthLabel('2027-01')).toBe('Styczeń 2027');
    // Sunday belongs to the week that started on Monday.
    const [m2] = weekDays(new Date(2026, 11, 6, 23).getTime());
    expect(m2.getDate()).toBe(30);
  });

  it('computeScores sends every past month since November 2026 (0 included), not the current one', () => {
    const w = (id: string, y: number, m: number, d: number): Workout => ({
      id,
      name: 'A',
      startedAt: new Date(y, m - 1, d, 10).getTime(),
      endedAt: new Date(y, m - 1, d, 11).getTime(),
      source: 'app',
    });
    const workouts = [w('a', 2026, 10, 30), w('b', 2026, 11, 3), w('c', 2026, 11, 30), w('d', 2027, 1, 2), w('e', 2027, 2, 1)];
    const now = new Date(2027, 1, 3, 12).getTime(); // February 2027
    const out = computeScores({ workouts, sets: [], body: [] }, now, { workouts: true, bench: false }, undefined);
    expect(out.workoutsMonth).toBe(1);
    expect(out.history).toEqual({ '2026-11': 2, '2026-12': 0, '2027-01': 1 });
    // In the first ranking month there is no past yet; without sharing workouts no history at all.
    expect(computeScores({ workouts, sets: [], body: [] }, new Date(2026, 10, 30).getTime(), { workouts: true, bench: false }, undefined).history).toBeUndefined();
    expect(computeScores({ workouts, sets: [], body: [] }, now, { workouts: false, bench: false }, undefined).history).toBeUndefined();
  });
});
