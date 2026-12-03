import { DELT_LABEL, deltChipLabel, deltHeadsOf, type DeltHead } from './deltHeads';
import { S } from '../i18n';
import type { Exercise } from './types';

export const MUSCLES: readonly string[] = [
  'abdominals',
  'abductors',
  'adductors',
  'biceps',
  'calves',
  'chest',
  'forearms',
  'glutes',
  'hamstrings',
  'lats',
  'lower back',
  'middle back',
  'neck',
  'quadriceps',
  'shoulders',
  'traps',
  'triceps',
] as const;

export const MUSCLE_PL: Record<string, string> = S.exercises.muscles;

/** Filter values for the deltoid heads, listed right after "shoulders" in the Mięśnie filter. */
export const SHOULDER_HEAD_FILTERS = ['shoulders:front', 'shoulders:side', 'shoulders:rear'] as const;

export const MUSCLE_FILTER_OPTIONS: readonly string[] = MUSCLES.flatMap((m) =>
  m === 'shoulders' ? [m, ...SHOULDER_HEAD_FILTERS] : [m],
);

export function muscleLabel(m: string): string {
  if (m.startsWith('shoulders:')) {
    const head = m.slice('shoulders:'.length) as DeltHead;
    if (head in DELT_LABEL) return deltChipLabel(head);
  }
  return MUSCLE_PL[m] ?? m;
}

/** Labels of an exercise's muscles in a role; "Barki" becomes one "Barki — bok" per known head. */
export function exerciseMuscleLabels(
  ex: Pick<Exercise, 'primaryMuscles' | 'secondaryMuscles' | 'delts'>,
  role: 'primary' | 'secondary',
): string[] {
  const heads = deltHeadsOf(ex, role);
  return (role === 'primary' ? ex.primaryMuscles : ex.secondaryMuscles).flatMap((m) =>
    m === 'shoulders' && heads.length > 0 ? heads.map(deltChipLabel) : [muscleLabel(m)],
  );
}

export const EQUIPMENT: readonly string[] = [
  'bands',
  'barbell',
  'body only',
  'cable',
  'dumbbell',
  'e-z curl bar',
  'exercise ball',
  'foam roll',
  'kettlebells',
  'machine',
  'medicine ball',
  'other',
] as const;

export const EQUIPMENT_PL: Record<string, string> = S.exercises.equipmentNames;

export function equipmentLabel(e: string | null): string {
  if (e === null) return S.exercises.noEquipment;
  return EQUIPMENT_PL[e] ?? e;
}

export const LEVEL_PL: Record<string, string> = S.exercises.levels;
