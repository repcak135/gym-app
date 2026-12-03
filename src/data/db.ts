import Dexie, { type Table } from 'dexie';
import type { Exercise, ExerciseNote, Plan, Workout, WorkoutSet, AppSettings, ExerciseAlias, BodyEntry } from './types';
import { getLang } from '../i18n/lang';

export class GymDatabase extends Dexie {
  exercises!: Table<Exercise, string>;
  notes!: Table<ExerciseNote, string>;
  plans!: Table<Plan, string>;
  workouts!: Table<Workout, string>;
  sets!: Table<WorkoutSet, string>;
  settings!: Table<AppSettings, string>;
  aliases!: Table<ExerciseAlias, string>;
  body!: Table<BodyEntry, string>;

  constructor() {
    super('gym-app');
    this.version(1).stores({
      exercises: 'id, name',
      notes: 'exerciseId',
      plans: 'id',
      workouts: 'id, startedAt, importKey',
      sets: 'id, workoutId, exerciseId, [exerciseId+workoutId]',
      settings: 'key',
      aliases: 'sourceName',
    });
    this.version(2).stores({ body: 'id, date' });
  }
}

export const db = new GymDatabase();

/**
 * English mode: a built-in exercise reads with its English name as `name` and the Polish one in
 * `nameEn` (so search and the CSV import still match both). Only custom exercises (no `nameEn`)
 * are ever written back whole, so the swapped names never reach the database.
 */
export function englishNames(ex: Exercise): Exercise {
  return ex && ex.nameEn && !ex.custom ? { ...ex, name: ex.nameEn, nameEn: ex.name } : ex;
}

if (getLang() === 'en') db.exercises.hook('reading', englishNames);
