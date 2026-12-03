// Muscle vocabulary of all exercise sources (free-exercise-db words; x- extras and openGym
// are mapped onto the same words) → chart groups and body silhouette parts.
import type { DeltHead } from './deltHeads';
import { S } from '../i18n';

export type MuscleGroup =
  | 'klatka'
  | 'plecy'
  | 'barki'
  | 'nogi'
  | 'biceps'
  | 'triceps'
  | 'brzuch'
  | 'lydki'
  | 'posladki'
  | 'przedramiona';

// Colours: validated categorical palette (dataviz reference dark steps + 2 slots), adjacent-pair CVD-safe on --surface.
export const MUSCLE_GROUPS: readonly { key: MuscleGroup; label: string; color: string }[] = [
  { key: 'klatka', label: S.history.muscleGroups.klatka, color: '#3987e5' },
  { key: 'plecy', label: S.history.muscleGroups.plecy, color: '#d95926' },
  { key: 'barki', label: S.history.muscleGroups.barki, color: '#199e70' },
  { key: 'nogi', label: S.history.muscleGroups.nogi, color: '#c98500' },
  { key: 'biceps', label: S.history.muscleGroups.biceps, color: '#d55181' },
  { key: 'triceps', label: S.history.muscleGroups.triceps, color: '#0ca30c' },
  { key: 'brzuch', label: S.history.muscleGroups.brzuch, color: '#9085e9' },
  { key: 'lydki', label: S.history.muscleGroups.lydki, color: '#e66767' },
  { key: 'posladki', label: S.history.muscleGroups.posladki, color: '#2f9fb8' },
  { key: 'przedramiona', label: S.history.muscleGroups.przedramiona, color: '#b5651d' },
];

export type BodyPart =
  | 'chest'
  | 'abs'
  | 'obliques'
  | 'biceps'
  | 'triceps'
  | 'forearm'
  | 'front-deltoids'
  | 'back-deltoids'
  | 'trapezius'
  | 'upper-back'
  | 'lower-back'
  | 'quadriceps'
  | 'hamstring'
  | 'adductor'
  | 'abductors'
  | 'calves'
  | 'gluteal'
  | 'neck';

export const BODY_PART_LABEL: Record<BodyPart, string> = {
  chest: S.history.bodyParts.chest,
  abs: S.history.bodyParts.abs,
  obliques: S.history.bodyParts.obliques,
  biceps: S.history.bodyParts.biceps,
  triceps: S.history.bodyParts.triceps,
  forearm: S.history.bodyParts.forearm,
  'front-deltoids': S.history.bodyParts.frontDeltoids,
  'back-deltoids': S.history.bodyParts.backDeltoids,
  trapezius: S.history.bodyParts.trapezius,
  'upper-back': S.history.bodyParts.upperBack,
  'lower-back': S.history.bodyParts.lowerBack,
  quadriceps: S.history.bodyParts.quadriceps,
  hamstring: S.history.bodyParts.hamstring,
  adductor: S.history.bodyParts.adductor,
  abductors: S.history.bodyParts.abductors,
  calves: S.history.bodyParts.calves,
  gluteal: S.history.bodyParts.gluteal,
  neck: S.history.bodyParts.neck,
};

const MAP: Record<string, [MuscleGroup, BodyPart[]]> = {
  chest: ['klatka', ['chest']],
  lats: ['plecy', ['upper-back']],
  'middle back': ['plecy', ['upper-back']],
  'lower back': ['plecy', ['lower-back']],
  traps: ['plecy', ['trapezius']],
  neck: ['plecy', ['neck']],
  shoulders: ['barki', ['front-deltoids', 'back-deltoids']],
  quadriceps: ['nogi', ['quadriceps']],
  hamstrings: ['nogi', ['hamstring']],
  adductors: ['nogi', ['adductor']],
  abductors: ['nogi', ['abductors']],
  biceps: ['biceps', ['biceps']],
  triceps: ['triceps', ['triceps']],
  abdominals: ['brzuch', ['abs', 'obliques']],
  calves: ['lydki', ['calves']],
  glutes: ['posladki', ['gluteal']],
  forearms: ['przedramiona', ['forearm']],
};

export const MUSCLE_TO_GROUP: Record<string, MuscleGroup> = Object.fromEntries(
  Object.entries(MAP).map(([m, [g]]) => [m, g]),
);
export const MUSCLE_TO_BODY: Record<string, BodyPart[]> = Object.fromEntries(
  Object.entries(MAP).map(([m, [, parts]]) => [m, parts]),
);

export function muscleGroup(m: string): MuscleGroup | undefined {
  return MUSCLE_TO_GROUP[m.trim().toLowerCase()];
}

export function bodyParts(m: string): BodyPart[] {
  return MUSCLE_TO_BODY[m.trim().toLowerCase()] ?? [];
}

const HEAD_PART: Record<DeltHead, BodyPart> = { front: 'front-deltoids', side: 'front-deltoids', rear: 'back-deltoids' };

/**
 * Silhouette parts of a muscle list. With known deltoid heads (of the same role) "shoulders" lights only
 * the matching deltoid parts; without heads it keeps lighting both.
 */
export function bodyPartsOf(muscles: string[], heads: DeltHead[] = []): BodyPart[] {
  const out = new Set<BodyPart>();
  for (const m of muscles) {
    if (m.trim().toLowerCase() === 'shoulders' && heads.length > 0) for (const h of heads) out.add(HEAD_PART[h]);
    else for (const p of bodyParts(m)) out.add(p);
  }
  return [...out];
}
