import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './db';
import { updateSettings } from './settings';
import { setTargets, timeTargets } from './setTargets';
import { createPlan, addDay, addItems, updateItem, getLastPlanDayId } from './plans';
import {
  getActiveWorkout,
  startWorkout,
  getWorkoutSets,
  completeSet,
  uncompleteSet,
  updateSet,
  setCurrentIndex,
  extendRest,
  skipRest,
  endRest,
  swapExercise,
  removeExercise,
  moveExercise,
  addExercises,
  addSet,
  finishWorkout,
  discardWorkout,
  summarizeWorkout,
  getLastSets,
  applyWeight,
  scaleWorkingWeights,
  replaceWarmups,
  setExerciseRest,
  linkExercises,
} from './workouts';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

async function planDay(exerciseIds = ['bench', 'row']) {
  const plan = await createPlan('P');
  const day = await addDay(plan.id, 'Day 1 Upper');
  await addItems(plan.id, day.id, exerciseIds);
  await updateItem(plan.id, day.id, 0, { warmupSets: 1, sets: 3, repsMin: 8, repsMax: 12, restSec: 90 });
  return { plan, day };
}

/** Starts, completes every set with the given weight/reps, finishes. */
async function doWorkout(planId: string, dayId: string, weight: number, reps: number, startedAt: number) {
  const w = await startWorkout({ planId, dayId });
  await db.workouts.update(w.id, { startedAt });
  for (const s of await getWorkoutSets(w.id)) {
    await updateSet(s.id, { weight, reps });
    await completeSet(s.id, startedAt + 1000);
  }
  await finishWorkout(w.id, startedAt + 3600_000);
  return w;
}

describe('startWorkout', () => {
  it('creates warm-up + working sets from the plan day and saves plan/day ids', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(w.name).toBe('Day 1 Upper');
    const sets = await getWorkoutSets(w.id);
    const bench = sets.filter((s) => s.exerciseId === 'bench');
    expect(bench.map((s) => s.warmup)).toEqual([true, false, false, false]);
    expect(bench[1]).toMatchObject({ weight: 0, reps: 8, exerciseOrder: 0 });
    expect(sets.filter((s) => s.exerciseId === 'row')).toHaveLength(3);
    await finishWorkout(w.id); // empty -> untouched
    expect((await getActiveWorkout())?.id).toBe(w.id);
  });

  it('returns the running workout instead of starting a second one', async () => {
    const a = await startWorkout({});
    const b = await startWorkout({});
    expect(b.id).toBe(a.id);
    expect(a.name).toBe('Trening');
  });

  it('a rest timer or swipe that lands after the workout was deleted does nothing', async () => {
    await expect(endRest('gone', 1)).resolves.toBeUndefined();
    await expect(skipRest('gone')).resolves.toBeUndefined();
    await expect(extendRest('gone', 15)).resolves.toBeUndefined();
    await expect(setCurrentIndex('gone', 1)).resolves.toBeUndefined();
    expect(await db.workouts.count()).toBe(0);
  });

  it('a double tap (two starts at once) opens only one workout', async () => {
    const [a, b] = await Promise.all([startWorkout({}), startWorkout({})]);
    expect(b.id).toBe(a.id);
    expect(await db.workouts.count()).toBe(1);
  });

  it('prefills from the last finished workout of that exercise', async () => {
    const { plan, day } = await planDay();
    await doWorkout(plan.id, day.id, 35, 10, 1_000_000);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    const bench = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench' && !s.warmup);
    // Prefill repeats exactly what was done last time; the target is only a hint in the editor.
    expect(bench.map((s) => [s.weight, s.reps])).toEqual([[35, 10], [35, 10], [35, 10]]);
    expect(await getLastPlanDayId(plan.id)).toBe(day.id);
  });

  it('prefills each set with the last-time weight and reps; the target is computed separately', async () => {
    const { plan, day } = await planDay();
    await updateItem(plan.id, day.id, 0, { warmupSets: 0, sets: 2 });
    const first = await startWorkout({ planId: plan.id, dayId: day.id });
    await db.workouts.update(first.id, { startedAt: 1_000_000 });
    const [a, b] = (await getWorkoutSets(first.id)).filter((s) => s.exerciseId === 'bench');
    await updateSet(a.id, { weight: 30, reps: 12 });
    await updateSet(b.id, { weight: 30, reps: 10 });
    await completeSet(a.id, 1_001_000);
    await completeSet(b.id, 1_002_000);
    await finishWorkout(first.id, 1_003_000);
    const next = await startWorkout({ planId: plan.id, dayId: day.id });
    const bench = (await getWorkoutSets(next.id)).filter((s) => s.exerciseId === 'bench' && !s.warmup);
    expect(bench.map((s) => [s.weight, s.reps])).toEqual([[30, 12], [30, 10]]);
    // The progression target (shown as a hint + "Zastosuj") is still per set.
    const t = setTargets({ lastWorking: [{ weight: 30, reps: 12 }, { weight: 30, reps: 10 }], count: 2, repsMin: 8, repsMax: 12, step: 2.5, effort: 'close' });
    expect(t.map((x) => [x.weight, x.reps])).toEqual([[32.5, 8], [30, 11]]);
  });
});

describe('rep range and progression prefill', () => {
  async function dayWithRange(repsMin: number, repsMax: number) {
    const plan = await createPlan('R');
    const day = await addDay(plan.id, 'D');
    await addItems(plan.id, day.id, ['lift']);
    await updateItem(plan.id, day.id, 0, { sets: 3, warmupSets: 0, repsMin, repsMax });
    return { plan, day };
  }

  it('heavy lift 6–8: range comes from the plan item; prefill repeats 100 × 8, target is +2,5 kg × 6', async () => {
    const { plan, day } = await dayWithRange(6, 8);
    await doWorkout(plan.id, day.id, 100, 8, 1_000_000);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(w.exercises?.[0]).toMatchObject({ repsMin: 6, repsMax: 8 });
    const sets = await getWorkoutSets(w.id);
    expect(sets.map((s) => [s.weight, s.reps])).toEqual([[100, 8], [100, 8], [100, 8]]);
    const t = setTargets({ lastWorking: [{ weight: 100, reps: 8 }], count: 1, repsMin: 6, repsMax: 8, step: 2.5, effort: 'close' });
    expect([t[0].weight, t[0].reps]).toEqual([102.5, 6]);
  });

  it('isolation 10–12: prefill repeats 20 × 10; target is the same weight, +1 rep', async () => {
    const { plan, day } = await dayWithRange(10, 12);
    await doWorkout(plan.id, day.id, 20, 10, 1_000_000);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(w.exercises?.[0]).toMatchObject({ repsMin: 10, repsMax: 12 });
    expect((await getWorkoutSets(w.id)).map((s) => [s.weight, s.reps])).toEqual([[20, 10], [20, 10], [20, 10]]);
    const t = setTargets({ lastWorking: [{ weight: 20, reps: 10 }], count: 1, repsMin: 10, repsMax: 12, step: 2.5, effort: 'close' });
    expect([t[0].weight, t[0].reps]).toEqual([20, 11]);
  });

  it('exercise weightStep is used for the target; prefill stays at last time', async () => {
    const { plan, day } = await dayWithRange(6, 8);
    await db.exercises.put({ id: 'lift', name: 'Lift', primaryMuscles: [], secondaryMuscles: [], equipment: null, category: 'strength', instructions: [], images: [], custom: true, weightStep: 1 });
    await doWorkout(plan.id, day.id, 40, 8, 1_000_000);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect((await getWorkoutSets(w.id))[0]).toMatchObject({ weight: 40, reps: 8 });
    const t = setTargets({ lastWorking: [{ weight: 40, reps: 8 }], count: 1, repsMin: 6, repsMax: 8, step: 1, effort: 'close' });
    expect([t[0].weight, t[0].reps]).toEqual([41, 6]);
  });

  it('outside a plan (empty workout) the Ustawienia default range is used', async () => {
    await updateSettings({ defaultRepsMin: 10, defaultRepsMax: 15 });
    const w = await startWorkout({});
    await addExercises(w.id, ['curl']);
    expect((await db.workouts.get(w.id))?.exercises?.[0]).toMatchObject({ repsMin: 10, repsMax: 15 });
  });

  it('rir is stored per set and can be cleared', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['curl']);
    const [s] = await getWorkoutSets(w.id);
    await updateSet(s.id, { rir: 1 });
    expect((await db.sets.get(s.id))?.rir).toBe(1);
    await updateSet(s.id, { rir: 9 });
    expect((await db.sets.get(s.id))?.rir).toBe(5);
    await updateSet(s.id, { rir: null });
    expect((await db.sets.get(s.id))?.rir).toBeUndefined();
  });
});

describe('sets and rest', () => {
  it('completeSet starts the rest timer from the exercise rest time', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    const [first] = await getWorkoutSets(w.id);
    await completeSet(first.id, 50_000);
    const after = await db.workouts.get(w.id);
    expect(after?.restEndsAt).toBe(50_000 + 90_000);
    expect(after?.restTotalSec).toBe(90);
    await extendRest(w.id, 15, 60_000);
    expect((await db.workouts.get(w.id))?.restEndsAt).toBe(155_000);
    await skipRest(w.id);
    expect((await db.workouts.get(w.id))?.restEndsAt).toBeUndefined();
    await uncompleteSet(first.id);
    expect((await db.sets.get(first.id))?.completedAt).toBeUndefined();
  });

  it('updateSet ignores NaN and clamps', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench']);
    const [s] = await getWorkoutSets(w.id);
    await updateSet(s.id, { weight: Number.NaN, reps: -3 });
    expect(await db.sets.get(s.id)).toMatchObject({ weight: 0, reps: 0 });
    await updateSet(s.id, { weight: 37.5 });
    expect((await db.sets.get(s.id))?.weight).toBe(37.5);
  });

  it('resume: active workout keeps index, rest end and completed sets', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await setCurrentIndex(w.id, 1);
    const sets = await getWorkoutSets(w.id);
    await completeSet(sets[4].id, 10_000);
    const resumed = await getActiveWorkout();
    expect(resumed).toMatchObject({ id: w.id, currentIndex: 1, restEndsAt: 10_000 + 120_000 });
    expect((await getWorkoutSets(w.id)).filter((s) => s.completedAt)).toHaveLength(1);
  });

  it('addSet copies the last working set; applyWeight touches only undone working sets', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench']);
    const sets = await getWorkoutSets(w.id);
    await updateSet(sets[2].id, { weight: 50, reps: 6 });
    await addSet(w.id, 0);
    const after = await getWorkoutSets(w.id);
    expect(after).toHaveLength(4);
    expect(after[3]).toMatchObject({ weight: 50, reps: 6, setOrder: 3 });
    await completeSet(after[0].id);
    await applyWeight(w.id, 'bench', 60);
    const final = await getWorkoutSets(w.id);
    expect(final.map((s) => s.weight)).toEqual([0, 60, 60, 60]);
  });
});

describe('scaleWorkingWeights', () => {
  it('lowers only not-completed working sets', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench']);
    const sets = await getWorkoutSets(w.id);
    for (const s of sets) await updateSet(s.id, { weight: 60 });
    await completeSet(sets[0].id);
    await scaleWorkingWeights(w.id, 'bench', 2.5);
    expect((await getWorkoutSets(w.id)).map((s) => s.weight)).toEqual([60, 52.5, 52.5]);
  });
});

describe('replaceWarmups', () => {
  it('keeps completed warm-ups and working sets, puts the ramp between them', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    // bench: 1 warm-up + 3 working; add a second warm-up and complete the first one
    const before = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench');
    await completeSet(before[0].id);
    await updateSet(before[1].id, { warmup: true });
    const working = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench' && !s.warmup);
    for (const s of working) await updateSet(s.id, { weight: 100 });

    await replaceWarmups(w.id, 'bench', [
      { weight: 20, reps: 10 },
      { weight: 60, reps: 5 },
    ]);

    const bench = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench');
    expect(bench.map((s) => [s.warmup, s.weight])).toEqual([
      [true, before[0].weight],
      [true, 20],
      [true, 60],
      [false, 100],
      [false, 100],
    ]);
    expect(bench.map((s) => s.setOrder)).toEqual([0, 1, 2, 3, 4]);
    expect(bench[0].completedAt).toBeDefined();
    expect(bench.every((s) => s.exerciseOrder === 0)).toBe(true);
    const row = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'row');
    expect(row.length).toBeGreaterThan(0);
    const saved = await db.workouts.get(w.id);
    expect(saved!.exercises![0].warmupSets).toBe(3);
  });

  it('an empty ramp just removes the not-done warm-ups', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await replaceWarmups(w.id, 'bench', []);
    const bench = (await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench');
    expect(bench.some((s) => s.warmup)).toBe(false);
    expect((await db.workouts.get(w.id))!.exercises![0].warmupSets).toBe(0);
  });
});

describe('exercises mid-workout', () => {
  it('swap refuses when the exercise has completed sets', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    const [first] = await getWorkoutSets(w.id);
    await completeSet(first.id);
    await expect(swapExercise(w.id, 0, 'squat')).rejects.toThrow('Ćwiczenie ma zaliczone serie');
    expect((await getWorkoutSets(w.id)).filter((s) => s.exerciseId === 'bench')).toHaveLength(4);
  });

  it('swap replaces exercise and its sets in place', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await swapExercise(w.id, 1, 'squat');
    const after = await db.workouts.get(w.id);
    expect(after?.exercises?.map((e) => e.exerciseId)).toEqual(['bench', 'squat']);
    const sets = await getWorkoutSets(w.id);
    expect(sets.some((s) => s.exerciseId === 'row')).toBe(false);
    expect(sets.filter((s) => s.exerciseId === 'squat').every((s) => s.exerciseOrder === 1)).toBe(true);
  });

  it('remove deletes the sets and renumbers exerciseOrder', async () => {
    const { plan, day } = await planDay(['bench', 'row', 'squat']);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await setCurrentIndex(w.id, 2);
    await removeExercise(w.id, 0);
    const after = await db.workouts.get(w.id);
    expect(after?.exercises?.map((e) => e.exerciseId)).toEqual(['row', 'squat']);
    expect(after?.currentIndex).toBe(1);
    const sets = await getWorkoutSets(w.id);
    expect(sets.some((s) => s.exerciseId === 'bench')).toBe(false);
    expect(sets.filter((s) => s.exerciseId === 'squat').every((s) => s.exerciseOrder === 1)).toBe(true);
  });

  it('moveExercise reorders exercises and sets, currentIndex follows the shown exercise', async () => {
    const { plan, day } = await planDay(['a', 'b', 'c']);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    const [first] = await getWorkoutSets(w.id);
    await completeSet(first.id, 5000);
    const restEndsAt = (await db.workouts.get(w.id))!.restEndsAt;
    await moveExercise(w.id, 0, 2);
    const after = await db.workouts.get(w.id);
    expect(after?.exercises?.map((e) => e.exerciseId)).toEqual(['b', 'c', 'a']);
    expect(after?.currentIndex).toBe(2);
    expect(after?.restEndsAt).toBe(restEndsAt);
    const sets = await db.sets.where('workoutId').equals(w.id).toArray();
    for (const [id, order] of [['b', 0], ['c', 1], ['a', 2]] as const) {
      expect(sets.filter((s) => s.exerciseId === id).every((s) => s.exerciseOrder === order)).toBe(true);
    }
    expect((await db.sets.get(first.id))?.completedAt).toBe(5000);
    // current stays on the same exercise when another one moves around it
    await setCurrentIndex(w.id, 1); // c
    await moveExercise(w.id, 0, 2); // b to the end: [c, a, b]
    expect((await db.workouts.get(w.id))?.currentIndex).toBe(0);
  });

  it('moveExercise ignores same or out-of-range indexes', async () => {
    const { plan, day } = await planDay(['a', 'b']);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await moveExercise(w.id, 0, 0);
    await moveExercise(w.id, 0, 5);
    await moveExercise(w.id, -1, 1);
    expect((await db.workouts.get(w.id))?.exercises?.map((e) => e.exerciseId)).toEqual(['a', 'b']);
  });

  it('addExercises skips exercises already in the workout', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench', 'bench', 'row']);
    expect((await db.workouts.get(w.id))?.exercises?.map((e) => e.exerciseId)).toEqual(['bench', 'row']);
  });
});

describe('finish and summary', () => {
  it('finish drops undone sets; empty finish leaves the workout for discarding', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench']);
    expect(await finishWorkout(w.id)).toBe('empty');
    const sets = await getWorkoutSets(w.id);
    await completeSet(sets[0].id);
    expect(await finishWorkout(w.id, Date.now())).toBe('finished');
    expect(await getWorkoutSets(w.id)).toHaveLength(1);
    expect(await getActiveWorkout()).toBeUndefined();

    const w2 = await startWorkout({});
    await discardWorkout(w2.id);
    expect(await db.workouts.get(w2.id)).toBeUndefined();
  });

  it('summary excludes warm-ups and reports records only against earlier history', async () => {
    const { plan, day } = await planDay(['bench']);
    const first = await doWorkout(plan.id, day.id, 40, 10, 1_000_000);
    const s1 = await summarizeWorkout(first.id);
    expect(s1.records).toEqual([]); // first time: no records
    expect(s1.sets).toBe(3); // warm-up not counted
    expect(s1.volume).toBe(1200);
    expect(s1.durationSec).toBe(3600);

    const second = await doWorkout(plan.id, day.id, 45, 10, 2_000_000);
    const s2 = await summarizeWorkout(second.id);
    expect(s2.records.map((r) => r.kind).sort()).toEqual(['e1rm', 'volume', 'weight']);
    expect(s2.records.find((r) => r.kind === 'weight')?.value).toBe(45);

    const last = await getLastSets('bench');
    expect(last.every((s) => s.workoutId === second.id)).toBe(true);
  });

  it('a heavier warm-up is not a record', async () => {
    const { plan, day } = await planDay(['bench']);
    await doWorkout(plan.id, day.id, 40, 10, 1_000_000);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    const sets = await getWorkoutSets(w.id);
    await updateSet(sets[0].id, { weight: 100, reps: 10 }); // warm-up
    await completeSet(sets[0].id);
    await updateSet(sets[1].id, { weight: 40, reps: 5 });
    await completeSet(sets[1].id);
    await finishWorkout(w.id);
    expect((await summarizeWorkout(w.id)).records).toEqual([]);
  });
});

describe('timed sets', () => {
  it('prefills a hold from targetSec, then the last-time duration (target +5 s is a hint), and updateSet stores duration', async () => {
    await db.exercises.put({ id: 'plank-x', name: 'Plank X', measure: 'time' } as never);
    const plan = await createPlan('T');
    const day = await addDay(plan.id, 'D');
    await addItems(plan.id, day.id, ['plank-x']);
    await updateItem(plan.id, day.id, 0, { sets: 2, targetSec: 45 });
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    let sets = await getWorkoutSets(w.id);
    expect(sets.map((s) => s.durationSec)).toEqual([45, 45]);
    expect(sets.every((s) => s.reps === 0)).toBe(true);
    await updateSet(sets[0].id, { durationSec: 40.4 });
    await updateSet(sets[1].id, { durationSec: -3, distanceM: 12.6 });
    sets = await getWorkoutSets(w.id);
    expect(sets.map((s) => s.durationSec)).toEqual([40, 0]);
    expect(sets[1].distanceM).toBe(13);
    await completeSet(sets[0].id);
    await completeSet(sets[1].id);
    expect(await finishWorkout(w.id)).toBe('finished');
    const next = await startWorkout({ planId: plan.id, dayId: day.id });
    const nextSets = await getWorkoutSets(next.id);
    expect(nextSets.map((s) => s.durationSec)).toEqual([40, 45]);
    expect(timeTargets({ lastDurations: [40, 0], count: 2, targetSec: 45 }).map((x) => x.durationSec)).toEqual([45, 5]);
    await addSet(next.id, 0);
    expect((await getWorkoutSets(next.id)).at(-1)?.durationSec).toBeDefined();
    expect((await summarizeWorkout(w.id)).sets).toBe(2);
  });
});

describe('setExerciseRest', () => {
  it('changes the rest of a plain item only', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(await setExerciseRest(w.id, 0, 150)).toBe(false);
    const cur = await db.workouts.get(w.id);
    expect(cur!.exercises![0].restSec).toBe(150);
    expect(cur!.exercises![1].restSec).not.toBe(150);
    expect((await db.plans.get(plan.id))!.days[0].items[0].restSec).toBe(90);
  });

  it('writes to the last item of a superset group', async () => {
    const { plan, day } = await planDay(['bench', 'row']);
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(await linkExercises(w.id, 0)).toBe(true);
    const before = (await db.workouts.get(w.id))!.exercises!;
    await setExerciseRest(w.id, 0, 200);
    const after = (await db.workouts.get(w.id))!.exercises!;
    expect(after[1].restSec).toBe(200);
    expect(after[0].restSec).toBe(before[0].restSec);
  });

  it('alsoPlan updates the plan day item and returns true', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    expect(await setExerciseRest(w.id, 0, 180, true)).toBe(true);
    expect((await db.plans.get(plan.id))!.days[0].items[0].restSec).toBe(180);
    expect((await db.workouts.get(w.id))!.exercises![0].restSec).toBe(180);
  });

  it('alsoPlan without a plan returns false', async () => {
    const w = await startWorkout({});
    await addExercises(w.id, ['bench']);
    expect(await setExerciseRest(w.id, 0, 120, true)).toBe(false);
    expect((await db.workouts.get(w.id))!.exercises![0].restSec).toBe(120);
  });

  it('clamps to 0..600', async () => {
    const { plan, day } = await planDay();
    const w = await startWorkout({ planId: plan.id, dayId: day.id });
    await setExerciseRest(w.id, 0, 9999);
    expect((await db.workouts.get(w.id))!.exercises![0].restSec).toBe(600);
    await setExerciseRest(w.id, 0, -5);
    expect((await db.workouts.get(w.id))!.exercises![0].restSec).toBe(0);
  });
});
