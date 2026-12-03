// English texts (common). Same keys as ../pl/common.ts (the type enforces it).
import type pl from '../pl/common';
import { pluralEn as p } from '../plural';

const en: typeof pl = {
  workouts: (n) => `${n} ${p(n, 'workout', 'workouts')}`,
  sets: (n) => `${n} ${p(n, 'set', 'sets')}`,
  exercises: (n) => `${n} ${p(n, 'exercise', 'exercises')}`,
  days: (n) => `${n} ${p(n, 'day', 'days')}`,
  workingSets: (n) => `${n} working ${p(n, 'set', 'sets')}`,
};

export default en;
