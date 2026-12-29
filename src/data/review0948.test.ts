import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db } from './db';
import { BackupError, createBackup, parseBackup, restoreBackup } from './backup';
import { parseCsv } from './csvImport';
import { exercisesReady, filterExercises, startSeeding } from './exercises';
import { createPlanFromTemplate } from './templates';
import { importSharedPlan } from './planShare';
import { addDay, addItems, createPlan, linkWithNext, updateItem } from './plans';
import { diffWorkoutVsPlan, saveWorkoutAsDay } from './planSync';
import { removeItemUndoable } from './undoable';
import { addExercises, endRest, getActiveWorkout, getWorkoutSets, startWorkout } from './workouts';
import { listFinishedWorkouts } from './history';
import { loadStatsInput } from './stats';
import { updateSettings } from './settings';
import type { Exercise } from './types';

beforeEach(async () => {
  await db.delete();
  await db.open();
});
afterEach(() => {
  vi.restoreAllMocks();
  startSeeding(async () => {});
});

const run: Exercise = {
  id: 'run', name: 'Run', primaryMuscles: [], secondaryMuscles: [], equipment: null,
  category: '', instructions: [], images: [], custom: false, measure: 'reps', measureOverride: 'timeDistance',
};

it('rejects missing data and missing tables before replacing local plans', async () => {
  const file = await createBackup();
  const plan = await createPlan('local');
  const restore = async (data: unknown, formatVersion = 1) =>
    restoreBackup(parseBackup(JSON.stringify({ ...file, data, formatVersion })));
  await expect(restore(undefined)).rejects.toThrow(BackupError);
  for (const key of Object.keys(file.data)) {
    await expect(restore({ ...file.data, [key]: undefined })).rejects.toThrow(BackupError);
  }
  await expect(restore({ ...file.data, sets: undefined }, 0)).rejects.toThrow(BackupError);
  expect(await db.plans.get(plan.id)).toEqual(plan);
  await restore(file.data);
  expect(await db.plans.count()).toBe(0);
});

it('checks primary keys, including notes and aliases, but keeps orphan sets', async () => {
  const file = await createBackup();
  const set = { id: 's', workoutId: 'old', exerciseId: 'e', reps: 1, weight: 0 };
  const read = (data: object) => parseBackup(JSON.stringify({ ...file, data: { ...file.data, ...data } }));
  expect(read({ sets: [set] }).data.sets).toEqual([set]);
  for (const [table, row] of Object.entries({
    sets: set, notes: { exerciseId: 'e', text: '' }, aliases: { sourceName: 'x', exerciseId: 'e' },
    exerciseOverrides: { id: 'e' },
  })) expect(() => read({ [table]: [row, row] })).toThrow(BackupError);
});

it('a delayed completion cannot clear an extended rest', async () => {
  const w = await startWorkout();
  await db.workouts.update(w.id, { restEndsAt: 200 });
  await endRest(w.id, 100);
  expect((await db.workouts.get(w.id))?.restEndsAt).toBe(200);
});

it('imports distance alone', () => {
  const csv = 'title,start_time,exercise_title,weight_kg,reps,distance_km,duration_seconds\nA,"30 Jun 2025, 19:56",Run,,,1.25,';
  expect(parseCsv(csv).rows).toMatchObject([{ reps: 0, distanceM: 1250 }]);
});

async function setup(ids: string[]) {
  const plan = await createPlan('P');
  const day = await addDay(plan.id, 'D');
  await addItems(plan.id, day.id, ids);
  return { planId: plan.id, dayId: day.id };
}

it.each(['save', 'add'])('%s takes targets from the first completed working set in set order', async (mode) => {
  await db.exercises.put(run);
  const target = await setup([]);
  const w = await startWorkout();
  await addExercises(w.id, [run.id]);
  const sets = await getWorkoutSets(w.id);
  for (const [i, s] of sets.entries()) {
    await db.sets.update(s.id, { completedAt: 10, warmup: i === 0, durationSec: 30 + i, distanceM: 100 + i });
  }
  const expected = { targetSec: 31, targetM: 101 };
  if (mode === 'save') {
    await saveWorkoutAsDay(w.id, target, 'Free');
    expect((await db.plans.get(target.planId))!.days[1].items[0]).toMatchObject(expected);
  } else {
    await db.workouts.update(w.id, { ...target, endedAt: 20 });
    expect(await diffWorkoutVsPlan(w.id)).toMatchObject([{ kind: 'add', item: expected }]);
  }
});

it.each(['time', 'distance', 'timeDistance'] as const)('%s uses only requested warmups', async (measureOverride) => {
  await db.exercises.put({ ...run, measureOverride });
  const target = await setup([run.id]);
  const item = (await db.plans.get(target.planId))!.days[0].items[0];
  expect(item.warmupSets).toBe(0);
  await updateItem(target.planId, target.dayId, 0, { warmupSets: 1, sets: 2 });
  const sets = await getWorkoutSets((await startWorkout(target)).id);
  expect(sets.map((s) => [s.setOrder, s.warmup])).toEqual([[0, true], [1, false], [2, false]]);
});

it.each([0, 1])('undo respects a new superset at position %i', async (at) => {
  const { planId, dayId } = await setup(['a', 'b', 'c', 'd']);
  await linkWithNext(planId, dayId, 0);
  const undo = await removeItemUndoable(planId, dayId, 0);
  await linkWithNext(planId, dayId, at);
  const items = async () => (await db.plans.get(planId))!.days[0].items;
  const groups = (await items()).map((i) => i.group);
  await undo();
  const restored = await items();
  expect(restored.slice(at + 1, at + 3).map((i) => i.group)).toEqual(groups.slice(at, at + 2));
  expect(!!restored[0].group).toBe(at === 1);
});

it.each(['template', 'share'])('%s refuses a failed seed and retries on demand', async (mode) => {
  const seed = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
  startSeeding(seed);
  const save = mode === 'template' ? createPlanFromTemplate('fbw-men')
    : importSharedPlan({ name: 'P', days: [], exercises: [run] });
  await expect(save).rejects.toThrow(/ćwiczeń/);
  expect(await db.plans.count()).toBe(0);
  expect(await db.exercises.count()).toBe(0);
  await Promise.all([exercisesReady(), exercisesReady()]);
  expect(seed).toHaveBeenCalledTimes(2);
});

it('rejects duplicate custom ids even when restore is called directly', async () => {
  const file = await createBackup();
  file.data.customExercises = [run, run];
  const local = await createPlan('local');
  await expect(restoreBackup(file)).rejects.toThrow(BackupError);
  expect(await db.plans.get(local.id)).toEqual(local);
});

it('reads the newest active workout by index', async () => {
  const spy = vi.spyOn(db.workouts, 'orderBy');
  const w = await startWorkout();
  await db.workouts.add({ ...w, id: 'import', startedAt: w.startedAt + 1, source: 'import' });
  expect((await getActiveWorkout())?.id).toBe(w.id);
  expect(spy).toHaveBeenCalledWith('startedAt');
});

it('limits history and muscle input to the half-open local range', async () => {
  const start = +new Date(2026, 2, 1);
  const end = +new Date(2026, 3, 1);
  for (const [i, startedAt] of [start - 1, start, end - 1, end].entries()) {
    const id = String(i);
    await db.workouts.add({ id, startedAt, name: id, source: 'import' });
    await db.sets.add({ id, workoutId: id, exerciseId: id, exerciseOrder: 0, setOrder: 0,
      warmup: i === 1, weight: 0, reps: 5, completedAt: startedAt });
  }
  const range = { start, end };
  expect.soft(await listFinishedWorkouts(range)).toMatchObject([{ sets: 1 }, { sets: 0, exercises: 1 }]);
  expect((await loadStatsInput(range)).sets.map((s) => s.id).sort()).toEqual(['1', '2']);
});

it('default warm-ups are not added to timed exercises, in a plan or a workout', async () => {
  await updateSettings({ defaultWarmupSets: 2 });
  await db.exercises.bulkAdd([run, { ...run, id: 'press', name: 'Press', measureOverride: undefined }]);
  const plan = await createPlan('p');
  const day = await addDay(plan.id, 'd');
  await addItems(plan.id, day.id, ['run', 'press']);
  expect((await db.plans.get(plan.id))!.days[0].items.map((i) => i.warmupSets)).toEqual([0, 2]);
  const w = await startWorkout();
  await addExercises(w.id, ['run', 'press']);
  expect((await getWorkoutSets(w.id)).filter((s) => s.warmup).map((s) => s.exerciseId)).toEqual(['press', 'press']);
});

it('"barbell squat" does not find a press done inside a squat cage', () => {
  const press = { ...run, id: 'press', name: 'Wyciskanie nad głowę', nameEn: 'Barbell Shoulder Press', aka: ['Barbell Seated Military Press (Inside Squat Cage)'] };
  expect(filterExercises([press], { query: 'barbell squat' } as Parameters<typeof filterExercises>[1])).toEqual([]);
  expect(filterExercises([press], { query: 'seated military press' } as Parameters<typeof filterExercises>[1])).toHaveLength(1);
});
