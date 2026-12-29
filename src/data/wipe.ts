import { db } from './db';
import { DEFAULT_SETTINGS } from './settings';
import type { AppSettings } from './types';

export interface UserDataCounts {
  /** Workouts and sets of every origin. */
  workouts: number;
  sets: number;
  importedWorkouts: number;
  importedSets: number;
  plans: number;
  notes: number;
  measurements: number;
  customExercises: number;
  aliases: number;
}

export async function countUserData(): Promise<UserDataCounts> {
  return db.transaction('r', [db.workouts, db.sets, db.plans, db.notes, db.body, db.exercises, db.aliases], async () => {
    const imported = await db.workouts.filter((w) => w.source === 'import').primaryKeys();
    const importedIds = new Set(imported);
    const importedSets = importedIds.size
      ? await db.sets.where('workoutId').anyOf([...importedIds]).count()
      : 0;
    return {
      workouts: await db.workouts.count(),
      sets: await db.sets.count(),
      importedWorkouts: importedIds.size,
      importedSets,
      plans: await db.plans.count(),
      notes: await db.notes.count(),
      measurements: await db.body.count(),
      customExercises: await db.exercises.filter((e) => e.custom).count(),
      aliases: await db.aliases.count(),
    };
  });
}

/** Deletes workouts imported from CSV with their sets and the remembered name matches. Everything else stays. */
export async function deleteImportedHistory(): Promise<{ workouts: number; sets: number }> {
  return db.transaction('rw', [db.workouts, db.sets, db.aliases], async () => {
    const ids = await db.workouts.filter((w) => w.source === 'import').primaryKeys();
    const sets = ids.length ? await db.sets.where('workoutId').anyOf(ids).delete() : 0;
    await db.workouts.bulkDelete(ids);
    await db.aliases.clear();
    return { workouts: ids.length, sets };
  });
}

/**
 * Deletes all user data (also clears any unfinished workout, which is a workout row).
 * The built-in catalogue stays, with its per-exercise settings reset; settings go back
 * to defaults except this phone's own choices (notifications, crash reports), exerciseDbVersion (the catalogue is not reseeded) and lastSeenVersion ("Co nowego" is not shown again).
 */
export async function deleteAllUserData(): Promise<void> {
  await db.transaction('rw', [db.plans, db.workouts, db.sets, db.notes, db.aliases, db.body, db.exercises, db.settings], async () => {
    const device = await db.settings.get('app');
    await Promise.all([
      db.plans.clear(), db.workouts.clear(), db.sets.clear(), db.notes.clear(), db.aliases.clear(), db.body.clear(),
    ]);
    await db.exercises.filter((e) => e.custom).delete();
    // Every user choice on a built-in exercise goes too (other names and measure were left behind
    // before 0.9.42; found by a Codex review).
    await db.exercises
      .filter((e) => e.weightStep !== undefined || e.barWeight !== undefined || e.userNames !== undefined || e.measureOverride !== undefined)
      .modify((e) => { delete e.weightStep; delete e.barWeight; delete e.userNames; delete e.measureOverride; });
    const settings: AppSettings = { ...DEFAULT_SETTINGS, key: 'app' };
    if (device?.exerciseDbVersion !== undefined) settings.exerciseDbVersion = device.exerciseDbVersion;
    if (device?.lastSeenVersion !== undefined) settings.lastSeenVersion = device.lastSeenVersion;
    // Notifications stay as they were: without the push id the server could not be told to stop and
    // kept sending the monthly summary. Turned-off crash reports must not come back on (0.9.47).
    for (const k of ['restPush', 'pushId', 'pushPromptDone', 'monthPush', 'errorReports'] as const) {
      if (device?.[k] !== undefined) Object.assign(settings, { [k]: device[k] });
    }
    await db.settings.clear();
    await db.settings.put(settings);
  });
  // Private things kept outside the database: an unsent report with its contact address, ranking
  // places, sent scores. The look, language and notification marks stay (this phone's choices).
  for (const k of ['gym.feedbackDraft', 'gym.feedbackScreen', 'gym.rankSeen', 'gym.rankLastSent', 'gym.cloudStatsBaseline']) {
    try {
      localStorage.removeItem(k);
      sessionStorage.removeItem(k);
    } catch {
      // private mode
    }
  }
}
