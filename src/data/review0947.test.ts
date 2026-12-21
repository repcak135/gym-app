import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { getSettings, updateSettings } from './settings';
import { addDay, addItems, bumpItem, createPlan, linkWithNext, updateItem } from './plans';
import { bumpSet, completeSet, finishWorkout, FORGOTTEN_AFTER_MS, getWorkoutSets, startWorkout, uncompleteSet } from './workouts';
import { applyPlanChanges, saveWorkoutAsDay } from './planSync';
import { removeItemUndoable } from './undoable';
import { deleteAllUserData } from './wipe';
import { decodePlan, encodePlan, importSharedPlan } from './planShare';
import type { Exercise } from './types';

// Fixes from the whole-project review of 2026-12-21 (0.9.47).

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function setup(ids = ['a', 'b', 'c']) {
  const plan = await createPlan('P');
  const day = await addDay(plan.id, 'D');
  await addItems(plan.id, day.id, ids);
  return { plan, day, start: () => startWorkout({ planId: plan.id, dayId: day.id }) };
}
const itemsOf = async (id: string) => (await db.plans.get(id))!.days[0].items;

describe('quick taps', () => {
  it('every tap on + counts, also when sent at the same moment', async () => {
    const { plan, day, start } = await setup();
    const w = await start();
    const [s] = await getWorkoutSets(w.id);
    await Promise.all([1, 2, 3, 4].map(() => bumpSet(s.id, 'weight', 2.5)));
    await Promise.all([1, 2, 3].map(() => bumpSet(s.id, 'reps', -5)));
    expect(await db.sets.get(s.id)).toMatchObject({ weight: 10, reps: 0 });
    const before = (await itemsOf(plan.id))[0].sets;
    await Promise.all([1, 2, 3].map(() => bumpItem(plan.id, day.id, 0, 'sets', 1)));
    expect((await itemsOf(plan.id))[0].sets).toBe(before + 3);
  });
});

describe('finishing a forgotten workout', () => {
  it('ends at the last set when it was long ago, else now', async () => {
    const { start } = await setup();
    const t = 1_800_000_000_000;
    const run = async (gap: number) => {
      const w = await start();
      await db.workouts.update(w.id, { startedAt: t });
      const [s] = await getWorkoutSets(w.id);
      await completeSet(s.id, t + 1_800_000);
      await finishWorkout(w.id, t + 1_800_000 + gap);
      return (await db.workouts.get(w.id))!.endedAt! - t;
    };
    expect(await run(14 * 3600_000)).toBe(1_800_000);
    expect(await run(FORGOTTEN_AFTER_MS)).toBe(1_800_000 + FORGOTTEN_AFTER_MS);
  });
});

describe('taking a set back', () => {
  it('stops the rest it started, but not one started by a newer set', async () => {
    const { start } = await setup();
    const w = await start();
    const [a, b] = await getWorkoutSets(w.id);
    await completeSet(a.id, 1000);
    await completeSet(b.id, 2000);
    await uncompleteSet(a.id);
    expect((await db.workouts.get(w.id))!.restEndsAt).toBeDefined();
    await uncompleteSet(b.id);
    expect((await db.workouts.get(w.id))!.restEndsAt).toBeUndefined();
  });
});

describe('plans keep supersets and targets', () => {
  it('saving a workout as a plan day', async () => {
    const { plan, day, start } = await setup();
    await linkWithNext(plan.id, day.id, 0);
    await updateItem(plan.id, day.id, 2, { targetSec: 45 });
    const w = await start();
    for (const s of await getWorkoutSets(w.id)) await completeSet(s.id);
    const res = await saveWorkoutAsDay(w.id, { newPlanName: 'New' }, 'X');
    const items = await itemsOf(res.planId);
    expect(items[0].group).toBeTruthy();
    expect(items[1].group).toBe(items[0].group);
    expect(items[2].group).toBeUndefined();
    expect(items[2].targetSec).toBe(45);
  });

  it('undo of a removed superset partner joins them again', async () => {
    const { plan, day } = await setup();
    await linkWithNext(plan.id, day.id, 0);
    const before = await itemsOf(plan.id);
    const restore = await removeItemUndoable(plan.id, day.id, 1);
    expect((await itemsOf(plan.id))[0].group).toBeUndefined();
    await restore();
    expect(await itemsOf(plan.id)).toEqual(before);
  });

  it('removing a partner through plan changes leaves no half superset', async () => {
    const { plan, day } = await setup();
    await linkWithNext(plan.id, day.id, 0);
    await applyPlanChanges(plan.id, day.id, [{ kind: 'remove', exerciseId: 'b' }]);
    expect((await itemsOf(plan.id)).some((i) => i.group)).toBe(false);
  });
});

describe('sharing and wiping', () => {
  it('a custom timed exercise in a shared plan stays timed', async () => {
    const own: Exercise = {
      id: 'custom-1', name: 'Moja deska', primaryMuscles: [], secondaryMuscles: [], equipment: null,
      category: 'strength', instructions: [], images: [], custom: true, measure: 'time',
    };
    await db.exercises.add(own);
    const { plan } = await setup(['custom-1']);
    const data = encodePlan((await db.plans.get(plan.id))!, new Map([[own.id, own]]));
    await db.exercises.clear();
    await updateSettings({ exerciseDbVersion: 999 });
    await importSharedPlan(decodePlan(data));
    expect((await db.exercises.get('custom-1'))!.measure).toBe('time');
  });

  it('deleting all data keeps the push id and turned-off crash reports', async () => {
    await updateSettings({ restPush: true, pushId: 'a'.repeat(32), errorReports: false, showRir: true });
    await deleteAllUserData();
    expect(await getSettings()).toMatchObject({ restPush: true, pushId: 'a'.repeat(32), errorReports: false, showRir: false });
  });
});
