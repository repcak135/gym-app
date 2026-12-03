// Polish texts (common). Source of truth: copied verbatim from the UI.
import { pluralPl as p } from '../plural';

const pl = {
  workouts: (n: number) => `${n} ${p(n, 'trening', 'treningi', 'treningów')}`,
  sets: (n: number) => `${n} ${p(n, 'seria', 'serie', 'serii')}`,
  exercises: (n: number) => `${n} ${p(n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}`,
  days: (n: number) => `${n} ${p(n, 'dzień', 'dni', 'dni')}`,
  workingSets: (n: number) => `${n} ${p(n, 'seria', 'serie', 'serii')} ${p(n, 'robocza', 'robocze', 'roboczych')}`,
};

export default pl;
