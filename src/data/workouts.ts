import { db } from './db';
import { S } from '../i18n';
import { getSettings } from './settings';
import { buildPrefill, epley1RM } from './progression';
import { deloadWeight } from './setTargets';
import { measureOf } from './measure';
import { groupAt, linkItems, moveGrouped, nextInRound, normalizeGroups, removeGrouped, unlinkItems } from './supersets';
import type { Workout, WorkoutExercise, WorkoutSet } from './types';

// Every function here is one short Dexie transaction, so closing the app at any
// moment of a workout keeps everything the user already entered.

/** A workout that counts as history (imported ones have no endedAt). */
export function isFinished(w: Workout): boolean {
  return w.endedAt !== undefined || w.source === 'import';
}

function byOrder(a: WorkoutSet, b: WorkoutSet): number {
  return a.exerciseOrder - b.exerciseOrder || a.setOrder - b.setOrder;
}

export async function getActiveWorkout(): Promise<Workout | undefined> {
  return db.workouts.orderBy('startedAt').reverse().filter((w) => w.source === 'app' && w.endedAt === undefined).first();
}

export async function getWorkoutSets(workoutId: string): Promise<WorkoutSet[]> {
  return (await db.sets.where('workoutId').equals(workoutId).toArray()).sort(byOrder);
}

/** Finished workouts containing the exercise, newest first, with their completed sets. */
export async function getExerciseHistory(
  exerciseId: string,
  excludeWorkoutId?: string,
): Promise<{ workout: Workout; sets: WorkoutSet[] }[]> {
  const sets = await db.sets.where('exerciseId').equals(exerciseId).toArray();
  const byWorkout = new Map<string, WorkoutSet[]>();
  for (const s of sets) {
    if (s.completedAt === undefined || s.workoutId === excludeWorkoutId) continue;
    const list = byWorkout.get(s.workoutId) ?? [];
    list.push(s);
    byWorkout.set(s.workoutId, list);
  }
  const workouts = await db.workouts.bulkGet([...byWorkout.keys()]);
  return workouts
    .filter((w): w is Workout => !!w && isFinished(w))
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((workout) => ({ workout, sets: byWorkout.get(workout.id)!.sort(byOrder) }));
}

export async function getLastSets(exerciseId: string, excludeWorkoutId?: string): Promise<WorkoutSet[]> {
  const history = await getExerciseHistory(exerciseId, excludeWorkoutId);
  return history[0]?.sets ?? [];
}

async function prefilledSets(workoutId: string, ex: WorkoutExercise, exerciseOrder: number): Promise<WorkoutSet[]> {
  const last = await getLastSets(ex.exerciseId, workoutId);
  const exercise = await db.exercises.get(ex.exerciseId);
  const measure = measureOf(exercise);
  const mk = (i: number, v: Partial<WorkoutSet> & { weight: number; reps: number; warmup: boolean }): WorkoutSet => ({
    id: crypto.randomUUID(),
    workoutId,
    exerciseId: ex.exerciseId,
    exerciseOrder,
    setOrder: i,
    ...v,
  });
  if (measure !== 'reps') {
    const lastWork = last.filter((s) => !s.warmup);
    const lastWarm = last.filter((s) => s.warmup);
    // Warm-ups must not shift last session's working values (0.9.48).
    return Array.from({ length: ex.warmupSets + ex.sets }, (_, i) => {
      const warmup = i < ex.warmupSets;
      const previous = warmup ? lastWarm : lastWork;
      const from = previous[warmup ? i : i - ex.warmupSets] ?? previous.at(-1);
      const base = { weight: from?.weight ?? 0, reps: 0, warmup };
      if (measure === 'time') return mk(i, { ...base, durationSec: from?.durationSec || ex.targetSec || 30 });
      const sec = from ? from.durationSec : measure === 'timeDistance' ? ex.targetSec : undefined;
      const m = from ? from.distanceM : ex.targetM;
      return mk(i, { ...base, ...(sec ? { durationSec: sec } : {}), ...(m ? { distanceM: m } : {}) });
    });
  }
  // Exactly what was done last time. The per-set target (setTargets) is only a suggestion with a
  // "Zastosuj" button in the set editor — the owner wants nothing changed automatically (0.9.10).
  const values = buildPrefill(last, ex.warmupSets, ex.sets, ex.repsMin);
  return values.map((v, i) => mk(i, v));
}

// One start at a time: a quick double tap used to run two starts in parallel; both saw no active
// workout and opened two (the second came back later as an empty workout). Found by a Codex review.
let starting: Promise<Workout> | null = null;

export function startWorkout(opts: { planId?: string; dayId?: string } = {}): Promise<Workout> {
  if (!starting) starting = startWorkoutNow(opts).finally(() => { starting = null; });
  return starting;
}

async function startWorkoutNow(opts: { planId?: string; dayId?: string }): Promise<Workout> {
  const active = await getActiveWorkout();
  if (active) return active;

  let name: string = S.workout.defaultName;
  let exercises: WorkoutExercise[] = [];
  if (opts.planId && opts.dayId) {
    const plan = await db.plans.get(opts.planId);
    const day = plan?.days.find((d) => d.id === opts.dayId);
    if (day) {
      name = day.name;
      // Plan items may repeat an exercise; a workout keeps one entry per exercise.
      const seen = new Set<string>();
      exercises = normalizeGroups(
        day.items
          .filter((it) => (seen.has(it.exerciseId) ? false : (seen.add(it.exerciseId), true)))
          .map((it) => ({ ...it })),
      );
    }
  }

  const workout: Workout = {
    id: crypto.randomUUID(),
    name,
    startedAt: Date.now(),
    planId: exercises.length || opts.dayId ? opts.planId : undefined,
    dayId: opts.dayId,
    source: 'app',
    exercises,
    currentIndex: 0,
  };
  const sets: WorkoutSet[] = [];
  for (let i = 0; i < exercises.length; i++) sets.push(...(await prefilledSets(workout.id, exercises[i], i)));
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.add(workout);
    await db.sets.bulkAdd(sets);
  });
  return workout;
}

async function mutateWorkout(workoutId: string, fn: (w: Workout) => void): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) throw new Error(S.workout.errors.workoutNotFound);
    fn(w);
    await db.workouts.put(w);
  });
}

/** Rest timer and pager state: a timer or swipe that lands just after the workout was finished or
 *  deleted has nothing left to change, so it is skipped instead of reported as a crash (0.9.41; an
 *  iPhone sent "Nie znaleziono treningu" from Start). */
async function mutateIfExists(workoutId: string, fn: (w: Workout) => void): Promise<void> {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) return;
    fn(w);
    await db.workouts.put(w);
  });
}

// One add at a time: a double tap in the picker used to add the same exercise's sets twice (Codex review, 0.9.42).
let adding: Promise<unknown> = Promise.resolve();

export function addExercises(workoutId: string, exerciseIds: string[]): Promise<void> {
  const run = adding.then(() => addExercisesNow(workoutId, exerciseIds));
  adding = run.catch(() => undefined);
  return run;
}

async function addExercisesNow(workoutId: string, exerciseIds: string[]): Promise<void> {
  const s = await getSettings();
  const w = await db.workouts.get(workoutId);
  if (!w) throw new Error(S.workout.errors.workoutNotFound);
  const list = [...(w.exercises ?? [])];
  const newSets: WorkoutSet[] = [];
  for (const exerciseId of exerciseIds) {
    if (list.some((e) => e.exerciseId === exerciseId)) continue;
    const ex: WorkoutExercise = {
      exerciseId,
      // As in addItems: the default warm-ups are only for exercises counted in reps (0.9.48).
      warmupSets: measureOf(await db.exercises.get(exerciseId)) === 'reps' ? s.defaultWarmupSets : 0,
      sets: s.defaultSets,
      repsMin: s.defaultRepsMin,
      repsMax: s.defaultRepsMax,
      restSec: s.defaultRestSec,
    };
    list.push(ex);
    newSets.push(...(await prefilledSets(workoutId, ex, list.length - 1)));
  }
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await mutateWorkout(workoutId, (cur) => {
      cur.exercises = list;
    });
    await db.sets.bulkAdd(newSets);
  });
}

export async function swapExercise(workoutId: string, index: number, newExerciseId: string): Promise<void> {
  const w = await db.workouts.get(workoutId);
  const old = w?.exercises?.[index];
  if (!w || !old) throw new Error(S.workout.errors.exerciseNotFound);
  if (w.exercises!.some((e) => e.exerciseId === newExerciseId)) throw new Error(S.workout.errors.exerciseAlreadyIn);
  const oldSets = await db.sets.where({ exerciseId: old.exerciseId, workoutId }).toArray();
  if (oldSets.some((s) => s.completedAt !== undefined)) throw new Error(S.workout.errors.exerciseHasDoneSets);
  const ex: WorkoutExercise = { ...old, exerciseId: newExerciseId };
  const sets = await prefilledSets(workoutId, ex, index);
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.bulkDelete(oldSets.map((s) => s.id));
    await db.sets.bulkAdd(sets);
    await mutateWorkout(workoutId, (cur) => {
      cur.exercises![index] = ex;
    });
  });
}

/**
 * Changes the rest length of an exercise in a running workout. In a superset the rest belongs
 * to the round, so it is stored on the group's last item. With `alsoPlan`, the same item of the
 * plan day the workout was started from gets the new rest too. Returns true when the plan changed.
 */
export async function setExerciseRest(
  workoutId: string,
  index: number,
  restSec: number,
  alsoPlan = false,
): Promise<boolean> {
  const sec = Math.min(600, Math.max(0, Math.round(restSec)));
  return db.transaction('rw', db.workouts, db.plans, async () => {
    const w = await db.workouts.get(workoutId);
    const list = w?.exercises;
    if (!w || !list || !list[index]) throw new Error(S.workout.errors.exerciseNotFound);
    const target = groupAt(list, index)?.end ?? index;
    list[target] = { ...list[target], restSec: sec };
    await db.workouts.put(w);
    if (!alsoPlan || !w.planId || !w.dayId) return false;
    const plan = await db.plans.get(w.planId);
    const day = plan?.days.find((d) => d.id === w.dayId);
    const item = day?.items.find((it) => it.exerciseId === list[target].exerciseId);
    if (!plan || !item) return false;
    item.restSec = sec;
    await db.plans.put(plan);
    return true;
  });
}

export async function removeExercise(workoutId: string, index: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId);
    const ex = w?.exercises?.[index];
    if (!w || !ex) throw new Error(S.workout.errors.exerciseNotFound);
    await db.sets.where({ exerciseId: ex.exerciseId, workoutId }).delete();
    w.exercises = removeGrouped(w.exercises!, index);
    w.currentIndex = Math.min(w.currentIndex ?? 0, Math.max(0, w.exercises.length - 1));
    await db.workouts.put(w);
    // Keep exerciseOrder equal to the position in the list.
    const order = new Map(w.exercises.map((e, i) => [e.exerciseId, i]));
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray();
    await db.sets.bulkPut(sets.map((s) => ({ ...s, exerciseOrder: order.get(s.exerciseId) ?? s.exerciseOrder })));
  });
}

/** Moves an exercise within the workout; sets keep their data, currentIndex follows the shown exercise. */
export async function moveExercise(workoutId: string, from: number, to: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId);
    const list = w?.exercises;
    if (!w || !list) return;
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const currentId = list[w.currentIndex ?? 0]?.exerciseId;
    const reordered = moveGrouped(list, from, to);
    list.splice(0, list.length, ...reordered);
    if (currentId !== undefined) {
      const ci = list.findIndex((e) => e.exerciseId === currentId);
      if (ci >= 0) w.currentIndex = ci;
    }
    await db.workouts.put(w);
    const order = new Map(list.map((e, i) => [e.exerciseId, i]));
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray();
    await db.sets.bulkPut(sets.map((s) => ({ ...s, exerciseOrder: order.get(s.exerciseId) ?? s.exerciseOrder })));
  });
}

/** Joins exercise `index` with the next one into a superset / circuit (max 3). Returns false when not possible. */
export async function linkExercises(workoutId: string, index: number): Promise<boolean> {
  let ok = false;
  await mutateWorkout(workoutId, (w) => {
    const next = w.exercises ? linkItems(w.exercises, index) : null;
    if (next) {
      w.exercises = next;
      ok = true;
    }
  });
  return ok;
}

export async function unlinkExercise(workoutId: string, index: number): Promise<void> {
  await mutateWorkout(workoutId, (w) => {
    if (w.exercises) w.exercises = unlinkItems(w.exercises, index);
  });
}

export async function updateSet(
  setId: string,
  patch: Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'warmup'>> & {
    rir?: number | null;
    durationSec?: number | null;
    distanceM?: number | null;
  },
): Promise<void> {
  const clean: Partial<WorkoutSet> = {};
  // null clears RIR (Dexie removes a property set to undefined).
  if (patch.rir === null) clean.rir = undefined;
  else if (typeof patch.rir === 'number' && Number.isFinite(patch.rir))
    clean.rir = Math.min(5, Math.max(0, Math.round(patch.rir)));
  if (typeof patch.weight === 'number' && Number.isFinite(patch.weight))
    clean.weight = Math.min(2000, Math.max(0, Math.round(patch.weight * 100) / 100));
  if (typeof patch.reps === 'number' && Number.isFinite(patch.reps))
    clean.reps = Math.min(999, Math.max(0, Math.round(patch.reps)));
  if (patch.durationSec === null) clean.durationSec = undefined;
  else if (typeof patch.durationSec === 'number' && Number.isFinite(patch.durationSec))
    clean.durationSec = Math.min(86400, Math.max(0, Math.round(patch.durationSec)));
  if (patch.distanceM === null) clean.distanceM = undefined;
  else if (typeof patch.distanceM === 'number' && Number.isFinite(patch.distanceM))
    clean.distanceM = Math.min(1000000, Math.max(0, Math.round(patch.distanceM)));
  if (typeof patch.warmup === 'boolean') clean.warmup = patch.warmup;
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const before = await db.sets.get(setId);
    await db.sets.update(setId, clean);
    if (before && typeof clean.warmup === 'boolean' && clean.warmup !== before.warmup) {
      await adjustCounts(before.workoutId, before.exerciseId, clean.warmup ? -1 : 1, clean.warmup ? 1 : -1);
    }
  });
}

/**
 * The − / + buttons: changes the value as stored now, not as last drawn. Quick taps used to be lost,
 * because the second one still added to the number from before the first (0.9.47).
 */
export async function bumpSet(
  setId: string,
  field: 'weight' | 'reps' | 'durationSec' | 'distanceM',
  delta: number,
): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const set = await db.sets.get(setId);
    if (set) await updateSet(setId, { [field]: Math.max(0, (set[field] ?? 0) + delta) });
  });
}

/** Sets suggested weight on all not-yet-done working sets of one exercise. */
export async function applyWeight(workoutId: string, exerciseId: string, weight: number): Promise<void> {
  await db.transaction('rw', db.sets, async () => {
    const sets = await db.sets.where({ exerciseId, workoutId }).toArray();
    await db.sets.bulkPut(
      sets.filter((s) => !s.warmup && s.completedAt === undefined).map((s) => ({ ...s, weight })),
    );
  });
}

/** Lowers the weight (~10%, by step) of all not-yet-done working sets of one exercise. */
export async function scaleWorkingWeights(workoutId: string, exerciseId: string, step: number): Promise<void> {
  await db.transaction('rw', db.sets, async () => {
    const sets = await db.sets.where({ exerciseId, workoutId }).toArray();
    await db.sets.bulkPut(
      sets
        .filter((s) => !s.warmup && s.completedAt === undefined)
        .map((s) => ({ ...s, weight: deloadWeight(s.weight, step) })),
    );
  });
}

export async function addSet(workoutId: string, index: number): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, db.exercises, async () => {
    const w = await db.workouts.get(workoutId);
    const ex = w?.exercises?.[index];
    if (!ex) throw new Error(S.workout.errors.exerciseNotFound);
    const sets = (await db.sets.where({ exerciseId: ex.exerciseId, workoutId }).toArray()).sort(byOrder);
    const last = sets.filter((s) => !s.warmup).at(-1) ?? sets.at(-1);
    const timed = measureOf(await db.exercises.get(ex.exerciseId)) !== 'reps';
    await db.sets.add({
      id: crypto.randomUUID(),
      workoutId,
      exerciseId: ex.exerciseId,
      exerciseOrder: index,
      setOrder: (sets.at(-1)?.setOrder ?? -1) + 1,
      weight: last?.weight ?? 0,
      reps: timed ? 0 : (last?.reps ?? ex.repsMin),
      warmup: false,
      ...(last?.durationSec ? { durationSec: last.durationSec } : {}),
      ...(last?.distanceM ? { distanceM: last.distanceM } : {}),
    });
    // The workout's exercise entry records the intended structure (used to suggest plan changes).
    ex.sets += 1;
    await db.workouts.put(w!);
  });
}

/**
 * Replaces the not-yet-done warm-ups of one exercise with the given ramp. Order becomes:
 * completed warm-ups, new warm-ups, working sets.
 */
export async function replaceWarmups(
  workoutId: string,
  exerciseId: string,
  ramp: { weight: number; reps: number }[],
): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId);
    const index = w?.exercises?.findIndex((e) => e.exerciseId === exerciseId) ?? -1;
    if (!w || index < 0) throw new Error(S.workout.errors.exerciseNotFound);
    const sets = (await db.sets.where({ exerciseId, workoutId }).toArray()).sort(byOrder);
    const stale = sets.filter((s) => s.warmup && s.completedAt === undefined);
    const doneWarmups = sets.filter((s) => s.warmup && s.completedAt !== undefined);
    const working = sets.filter((s) => !s.warmup);
    await db.sets.bulkDelete(stale.map((s) => s.id));
    const fresh: WorkoutSet[] = ramp.map((r) => ({
      id: crypto.randomUUID(),
      workoutId,
      exerciseId,
      exerciseOrder: index,
      setOrder: 0,
      weight: r.weight,
      reps: r.reps,
      warmup: true,
    }));
    const ordered = [...doneWarmups, ...fresh, ...working];
    await db.sets.bulkPut(ordered.map((s, i) => ({ ...s, setOrder: i })));
    w.exercises![index].warmupSets = doneWarmups.length + ramp.length;
    await db.workouts.put(w);
  });
}

/** Keeps WorkoutExercise.sets / warmupSets equal to the sets the user chose to keep. */
async function adjustCounts(workoutId: string, exerciseId: string, dWorking: number, dWarmup: number): Promise<void> {
  const w = await db.workouts.get(workoutId);
  const ex = w?.exercises?.find((e) => e.exerciseId === exerciseId);
  if (!w || !ex) return;
  ex.sets = Math.max(0, ex.sets + dWorking);
  ex.warmupSets = Math.max(0, ex.warmupSets + dWarmup);
  await db.workouts.put(w);
}

export async function removeSet(setId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const set = await db.sets.get(setId);
    if (!set) return;
    await db.sets.delete(setId);
    await adjustCounts(set.workoutId, set.exerciseId, set.warmup ? 0 : -1, set.warmup ? -1 : 0);
  });
}

export async function completeSet(setId: string, now = Date.now()): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const set = await db.sets.get(setId);
    if (!set) throw new Error(S.workout.errors.setNotFound);
    await db.sets.update(setId, { completedAt: now });
    const w = await db.workouts.get(set.workoutId);
    if (!w) return;
    const ex = w.exercises?.find((e) => e.exerciseId === set.exerciseId);
    let rest = ex?.restSec ?? (await getSettings()).defaultRestSec;
    let inRound = false;
    if (w.exercises && ex?.group) {
      const index = w.exercises.indexOf(ex);
      // One rest per round: it comes from the last exercise of the group.
      const end = groupAt(w.exercises, index)?.end;
      rest = (end !== undefined ? w.exercises[end]?.restSec : undefined) ?? rest;
      const all = await db.sets.where('workoutId').equals(set.workoutId).toArray();
      const remaining = w.exercises.map(
        (e) => all.filter((s) => s.exerciseId === e.exerciseId && s.completedAt === undefined).length,
      );
      inRound = !nextInRound(w.exercises, remaining, index).endOfRound;
    }
    w.restEndedAt = undefined;
    if (inRound) {
      w.restEndsAt = undefined;
      w.restTotalSec = undefined;
    } else if (rest > 0) {
      w.restEndsAt = now + rest * 1000;
      w.restTotalSec = rest;
    } else {
      w.restEndsAt = undefined;
      w.restTotalSec = undefined;
    }
    await db.workouts.put(w);
  });
}

export async function uncompleteSet(setId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    const set = await db.sets.get(setId);
    if (!set) return;
    const doneAt = set.completedAt ?? 0;
    delete set.completedAt;
    await db.sets.put(set);
    // The rest running now was started by the newest set: taking that one back stops it too (0.9.47).
    const others = await db.sets.where('workoutId').equals(set.workoutId).toArray();
    if (others.every((s) => (s.completedAt ?? 0) <= doneAt)) await skipRest(set.workoutId);
  });
}

export async function setCurrentIndex(workoutId: string, index: number): Promise<void> {
  // NaN came from a 0-wide pager (app hidden mid-scroll) and crashed the workout screen (0.9.14).
  if (!Number.isFinite(index)) return;
  await mutateIfExists(workoutId, (w) => {
    w.currentIndex = Math.max(0, Math.min(index, (w.exercises?.length ?? 1) - 1));
  });
}

export async function skipRest(workoutId: string): Promise<void> {
  await mutateIfExists(workoutId, (w) => {
    w.restEndsAt = undefined;
    w.restTotalSec = undefined;
    w.restEndedAt = undefined;
  });
}

/** The rest ran out on its own: clear it but remember when, for the "Koniec przerwy" bar. */
export async function endRest(workoutId: string, expectedEndsAt: number): Promise<void> {
  await mutateIfExists(workoutId, (w) => {
    if (w.restEndsAt !== expectedEndsAt) return;
    w.restEndedAt = expectedEndsAt;
    w.restEndsAt = undefined;
    w.restTotalSec = undefined;
  });
}

export async function extendRest(workoutId: string, sec: number, now = Date.now()): Promise<void> {
  await mutateIfExists(workoutId, (w) => {
    const base = Math.max(w.restEndsAt ?? now, now);
    w.restEndsAt = base + sec * 1000;
    w.restTotalSec = (w.restTotalSec ?? 0) + sec;
    w.restEndedAt = undefined;
  });
}

/** "Zakończ" pressed this long after the last set means it was forgotten: the workout ended at that set. */
export const FORGOTTEN_AFTER_MS = 60 * 60 * 1000;

/** 'empty' = nothing was completed; the workout is left untouched for the UI to offer discarding. */
export async function finishWorkout(workoutId: string, now = Date.now()): Promise<'finished' | 'empty'> {
  return db.transaction('rw', db.workouts, db.sets, async () => {
    const w = await db.workouts.get(workoutId);
    if (!w) throw new Error(S.workout.errors.workoutNotFound);
    const sets = await db.sets.where('workoutId').equals(workoutId).toArray();
    if (!sets.some((s) => s.completedAt !== undefined)) return 'empty';
    await db.sets.bulkDelete(sets.filter((s) => s.completedAt === undefined).map((s) => s.id));
    // Finished the next morning used to count as a 14-hour workout in every statistic (0.9.47).
    const lastDone = Math.max(...sets.map((s) => s.completedAt ?? 0));
    w.endedAt = now - lastDone > FORGOTTEN_AFTER_MS ? Math.max(lastDone, w.startedAt) : now;
    w.restEndsAt = undefined;
    w.restTotalSec = undefined;
    w.restEndedAt = undefined;
    await db.workouts.put(w);
    return 'finished';
  });
}

export async function discardWorkout(workoutId: string): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.sets.where('workoutId').equals(workoutId).delete();
    await db.workouts.delete(workoutId);
  });
}

export type RecordKind = 'weight' | 'e1rm' | 'volume' | 'reps';
export interface NewRecord {
  exerciseId: string;
  kind: RecordKind;
  value: number;
  /** For 'reps': more reps than ever at this weight (a weight done before). */
  weight?: number;
  reps?: number;
}
export interface WorkoutSummary {
  durationSec: number;
  sets: number;
  volume: number;
  records: NewRecord[];
}

function bests(sets: WorkoutSet[]): Record<Exclude<RecordKind, 'reps'>, number> {
  const working = sets.filter((s) => !s.warmup && s.completedAt !== undefined);
  return {
    weight: Math.max(0, ...working.filter((s) => s.reps > 0).map((s) => s.weight)),
    e1rm: Math.max(0, ...working.map((s) => epley1RM(s.weight, s.reps))),
    volume: working.reduce((sum, s) => sum + s.weight * s.reps, 0),
  };
}

/**
 * New records of one exercise in one workout against its earlier workouts (each an array of sets).
 * An exercise's first workout never counts (everything would be a "record").
 */
export function findNewRecords(exerciseId: string, nowSets: WorkoutSet[], earlier: WorkoutSet[][]): NewRecord[] {
  if (earlier.length === 0) return [];
  const records: NewRecord[] = [];
  const working = nowSets.filter((s) => !s.warmup && s.completedAt !== undefined);
  const now = bests(working);
  const before = { weight: 0, e1rm: 0, volume: 0 };
  for (const sets of earlier) {
    const b = bests(sets);
    before.weight = Math.max(before.weight, b.weight);
    before.e1rm = Math.max(before.e1rm, b.e1rm);
    before.volume = Math.max(before.volume, b.volume);
  }
  for (const kind of ['weight', 'e1rm', 'volume'] as const) {
    if (now[kind] > before[kind]) records.push({ exerciseId, kind, value: Math.round(now[kind] * 10) / 10 });
  }
  // Most reps at a weight used before. A set is no record when a heavier one already had as many reps;
  // when that heavier set is from this workout, the record is its.
  const done = working.filter((s) => s.reps > 0);
  const past = earlier.flat().filter((s) => !s.warmup && s.completedAt !== undefined && s.reps > 0);
  const usedWeights = new Set(past.map((s) => s.weight));
  let repsRecord: { weight: number; reps: number } | null = null;
  for (const s of done) {
    if (!usedWeights.has(s.weight) || past.some((p) => p.weight >= s.weight && p.reps >= s.reps)) continue;
    for (const c of done) {
      if (c.weight < s.weight || c.reps < s.reps) continue;
      if (!repsRecord || c.weight > repsRecord.weight || (c.weight === repsRecord.weight && c.reps > repsRecord.reps)) {
        repsRecord = { weight: c.weight, reps: c.reps };
      }
    }
  }
  // At a new heaviest weight the 'weight' record already says it.
  if (repsRecord && repsRecord.weight <= before.weight) {
    records.push({ exerciseId, kind: 'reps', value: repsRecord.reps, ...repsRecord });
  }
  return records;
}

export async function summarizeWorkout(workoutId: string): Promise<WorkoutSummary> {
  const w = await db.workouts.get(workoutId);
  if (!w) throw new Error(S.workout.errors.workoutNotFound);
  const sets = (await getWorkoutSets(workoutId)).filter((s) => s.completedAt !== undefined);
  const working = sets.filter((s) => !s.warmup);
  const records: NewRecord[] = [];
  const exerciseIds = [...new Set(working.map((s) => s.exerciseId))];
  for (const exerciseId of exerciseIds) {
    const earlier = (await getExerciseHistory(exerciseId, workoutId)).filter((h) => h.workout.startedAt < w.startedAt);
    records.push(...findNewRecords(exerciseId, working.filter((s) => s.exerciseId === exerciseId), earlier.map((h) => h.sets)));
  }
  return {
    durationSec: Math.max(0, Math.round(((w.endedAt ?? Date.now()) - w.startedAt) / 1000)),
    sets: working.length,
    volume: Math.round(working.reduce((sum, s) => sum + s.weight * s.reps, 0) * 10) / 10,
    records,
  };
}
