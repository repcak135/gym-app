import { S } from '../i18n';

/** Set difficulty as an RPE-style list. Stored data stays RIR (0..5, 5 = 5 or more). */
export interface DifficultyLevel {
  /** RPE as shown: "10", "5–6", "1–4". */
  rpe: string;
  rir: number;
  label: string;
  description: string;
  /** Spoken form of the reserve, e.g. "2 powtórzenia w zapasie". */
  spoken: string;
  color: string;
}

const T = S.workout.difficulty.levels;

export const DIFFICULTY_LEVELS: DifficultyLevel[] = [
  { rpe: '10', rir: 0, label: T[0].label, description: T[0].description, spoken: T[0].spoken, color: '#e5484d' },
  { rpe: '9', rir: 1, label: T[1].label, description: T[1].description, spoken: T[1].spoken, color: 'var(--accent)' },
  { rpe: '8', rir: 2, label: T[2].label, description: T[2].description, spoken: T[2].spoken, color: '#f5d90a' },
  { rpe: '7', rir: 3, label: T[3].label, description: T[3].description, spoken: T[3].spoken, color: 'var(--success)' },
  { rpe: '5–6', rir: 4, label: T[4].label, description: T[4].description, spoken: T[4].spoken, color: '#3e8ef7' },
  { rpe: '1–4', rir: 5, label: T[5].label, description: T[5].description, spoken: T[5].spoken, color: '#a35cf0' },
];

export function levelForRir(rir: number): DifficultyLevel {
  const r = Math.min(5, Math.max(0, Math.round(rir)));
  return DIFFICULTY_LEVELS.find((l) => l.rir === r) as DifficultyLevel;
}

/** "RPE 8" for rir 2; "RPE 5–6" for rir 4; "RPE 1–4" for rir 5+. */
export function rirToRpeLabel(rir: number): string {
  return S.workout.difficulty.rpe(levelForRir(rir).rpe);
}

/** Stored RIR for a row's RPE text ("8" -> 2, "5–6" -> 4). */
export function rpeToRir(rpe: string): number | undefined {
  return DIFFICULTY_LEVELS.find((l) => l.rpe === rpe)?.rir;
}
