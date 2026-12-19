import { describe, expect, it } from 'vitest';
import base from './exercise-db.json';
import extra from './exercises-extra.json';
import og from './exercises-og.json';
import { CLASSIC_IDS } from './classics';
import { filterExercises, fromDb, isAdvanced, isExactName, MERGED_EXERCISES, type RawExercise } from './exercises';
import { PLAN_TEMPLATES } from './templates';

const polish = og.polishNames as Record<string, string>;
const merged = og.aliases as Record<string, string[]>;
const all = [...base, ...extra, ...og.added]
  .filter((e) => !MERGED_EXERCISES[e.id])
  .map((e) => fromDb({ ...(e as unknown as RawExercise), mergedNames: merged[e.id], namePl: polish[e.id] ?? (e as { namePl?: string }).namePl }));
const ids = new Set(all.map((e) => e.id));
const classicHits = (query: string, muscle?: string) =>
  filterExercises(all, { query, muscle, classicsFirst: true }).filter((e) => !isAdvanced(e)).map((e) => e.id);

describe('classics', () => {
  it('lists each existing exercise once', () => {
    expect(CLASSIC_IDS.filter((id) => !ids.has(id))).toEqual([]);
    expect(new Set(CLASSIC_IDS).size).toBe(CLASSIC_IDS.length);
  });

  it('holds every exercise the plan templates use', () => {
    const used = [...new Set(PLAN_TEMPLATES.flatMap((t) => t.days.flatMap((d) => d.items.map((i) => i.exerciseId))))];
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((id) => !CLASSIC_IDS.includes(id))).toEqual([]);
  });

  it('puts the well-known exercise on top for everyday searches', () => {
    expect(classicHits('wyciskanie')[0]).toBe('Barbell_Bench_Press_-_Medium_Grip');
    expect(classicHits('przysiad')).toContain('Barbell_Squat');
    expect(classicHits('martwy ciąg').slice(0, 2)).toContain('Barbell_Deadlift');
    expect(classicHits('przysiad')[0]).toBe('Barbell_Squat');
  });

  it('a muscle typed into the search lists its exercises', () => {
    expect(classicHits('barki').length).toBeGreaterThan(15);
    expect(classicHits('łydki')).toContain('Seated_Calf_Raise');
    expect(classicHits('klatka')).toContain('Butterfly');
  });

  it('"wyciąg" does not match "wyciskanie", "drążek" still matches "drążka"', () => {
    expect(classicHits('wyciąg')).not.toContain('Barbell_Bench_Press_-_Medium_Grip');
    expect(classicHits('wyciąg')).toContain('Triceps_Pushdown');
    expect(classicHits('drążek')).toContain('Wide-Grip_Lat_Pulldown');
  });

  it('with a muscle filter lists exercises where it is the main muscle first', () => {
    expect(classicHits('', 'triceps')[0]).toBe('Triceps_Pushdown');
    expect(classicHits('', 'chest')[0]).toBe('Barbell_Bench_Press_-_Medium_Grip');
  });

  it('keeps used, own and exactly named exercises out of "advanced"', () => {
    const odd = all.find((e) => isAdvanced(e))!;
    expect(isAdvanced(odd, new Set([odd.id]))).toBe(false);
    expect(isAdvanced({ ...odd, custom: true })).toBe(false);
    expect(isExactName(odd, odd.name.toUpperCase())).toBe(true);
    expect(isExactName(odd, '')).toBe(false);
  });
});
