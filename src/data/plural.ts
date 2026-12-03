import { S } from '../i18n';
import { pluralPl } from '../i18n/plural';

/** Polish plural form for n: 1 trening, 2 treningi, 5 treningów. Kept for Polish-only callers. */
export const plural = pluralPl;

export const workoutsLabel = (n: number) => S.common.workouts(n);
export const setsLabel = (n: number) => S.common.sets(n);
export const exercisesLabel = (n: number) => S.common.exercises(n);
export const daysLabel = (n: number) => S.common.days(n);
export const workingSetsLabel = (n: number) => S.common.workingSets(n);
