import { db } from './db';
import { getSettings, updateSettings } from './settings';
import { deletePlan, deleteDay, removeItem } from './plans';
import { deleteWorkout } from './history';
import { deleteBodyEntry } from './body';
import { deleteCustomExercise } from './exercises';
import { groupAt, removeGrouped } from './supersets';
import { S } from '../i18n';

export type Restore = () => Promise<void>;

const clone = <T>(v: T): T => structuredClone(v);

export async function removePlanUndoable(id: string): Promise<Restore> {
  const plan = await db.plans.get(id);
  if (!plan) throw new Error(S.settings.undoable.planNotFound);
  const snapshot = clone(plan);
  const wasActive = (await getSettings()).activePlanId === id;
  await deletePlan(id);
  return async () => {
    await db.plans.put(snapshot);
    if (wasActive) {
      const { activePlanId } = await getSettings();
      const current = activePlanId ? await db.plans.get(activePlanId) : undefined;
      if (!current) await updateSettings({ activePlanId: id });
    }
  };
}

export async function removeDayUndoable(planId: string, dayId: string): Promise<Restore> {
  const plan = await db.plans.get(planId);
  if (!plan) throw new Error(S.settings.undoable.planNotFound);
  const index = plan.days.findIndex((d) => d.id === dayId);
  if (index === -1) throw new Error(S.settings.undoable.dayNotFound);
  const snapshot = clone(plan.days[index]);
  await deleteDay(planId, dayId);
  return async () => {
    await db.transaction('rw', db.plans, async () => {
      const current = await db.plans.get(planId);
      if (!current || current.days.some((d) => d.id === dayId)) return;
      current.days.splice(Math.min(index, current.days.length), 0, clone(snapshot));
      await db.plans.put(current);
    });
  };
}

export async function removeItemUndoable(planId: string, dayId: string, index: number): Promise<Restore> {
  const plan = await db.plans.get(planId);
  if (!plan) throw new Error(S.settings.undoable.planNotFound);
  const day = plan.days.find((d) => d.id === dayId);
  if (!day) throw new Error(S.settings.undoable.dayNotFound);
  const item = day.items[index];
  if (!item) throw new Error(S.settings.undoable.exerciseNotFound);
  const snapshot = clone(item);
  const group = groupAt(day.items, index);
  const after = removeGrouped(day.items, index);
  await removeItem(planId, dayId, index);
  return async () => {
    await db.transaction('rw', db.plans, async () => {
      const current = await db.plans.get(planId);
      const curDay = current?.days.find((d) => d.id === dayId);
      if (!current || !curDay) return;
      const items = curDay.items;
      const restored = clone(snapshot);
      let at = Math.min(index, items.length);
      // Rejoin only unchanged partners. Never split a newly formed superset (0.9.48).
      const partners = group ? after.slice(group.start, group.end) : [];
      const unchanged = group && partners.every((p, i) => {
        const cur = items[group.start + i];
        return cur?.exerciseId === p.exerciseId && cur.group === p.group;
      }) && items.filter((it) => it.group === snapshot.group).length === (partners.length > 1 ? partners.length : 0);
      if (group && unchanged) {
        partners.forEach((_, i) => { items[group.start + i].group = snapshot.group; });
      } else {
        delete restored.group;
        const block = groupAt(items, at);
        if (block && block.start < at) at = block.end + 1;
      }
      items.splice(at, 0, restored);
      await db.plans.put(current);
    });
  };
}

export async function removeWorkoutUndoable(id: string): Promise<Restore> {
  const workout = await db.workouts.get(id);
  if (!workout) throw new Error(S.settings.undoable.workoutNotFound);
  const sets = await db.sets.where('workoutId').equals(id).toArray();
  await deleteWorkout(id);
  return async () => {
    await db.transaction('rw', db.workouts, db.sets, async () => {
      await db.workouts.put(workout);
      await db.sets.bulkPut(sets);
    });
  };
}

export async function removeBodyEntryUndoable(id: string): Promise<Restore> {
  const entry = await db.body.get(id);
  if (!entry) throw new Error(S.settings.undoable.measurementNotFound);
  await deleteBodyEntry(id);
  return async () => {
    await db.body.put(entry);
  };
}

export async function removeCustomExerciseUndoable(
  id: string,
): Promise<{ ok: true; restore: Restore } | { ok: false; reason: string }> {
  const exercise = await db.exercises.get(id);
  const note = await db.notes.get(id);
  const result = await deleteCustomExercise(id);
  if (!result.ok) return result;
  return {
    ok: true,
    restore: async () => {
      await db.transaction('rw', db.exercises, db.notes, async () => {
        if (exercise) await db.exercises.put(exercise);
        if (note) await db.notes.put(note);
      });
    },
  };
}
