import { describe, it, expect } from 'vitest';
import { setTargets, timeTargets, effortOf, isStagnating, deloadWeight, lighterWeight, EFFORT_OPTIONS } from './setTargets';

const base = { repsMin: 8, repsMax: 12, step: 2.5, effort: 'close' as const };

describe('setTargets', () => {
  it('adds one rep when below the top of the range', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 30, reps: 9 }], count: 1 });
    expect(t).toEqual({ weight: 30, reps: 10, reason: 'reps', text: 'Ostatnio 9 powtórzeń — dorzuć 1' });
  });

  it('targets each set independently', () => {
    const t = setTargets({
      ...base,
      lastWorking: [
        { weight: 32.5, reps: 12 },
        { weight: 32.5, reps: 10 },
        { weight: 32.5, reps: 8 },
      ],
      count: 3,
    });
    expect(t.map((x) => [x.weight, x.reps, x.reason])).toEqual([
      [35, 8, 'top'],
      [32.5, 11, 'reps'],
      [32.5, 9, 'reps'],
    ]);
    expect(t[0].text).toBe('Ostatnio 12, czyli górna granica — weź 2,5 kg więcej i zacznij od 8');
  });

  it('repeats a set that felt too hard, unless the effort target is failure', () => {
    const last = [{ weight: 30, reps: 10, rir: 0 }];
    const [hard] = setTargets({ ...base, lastWorking: last, count: 1 });
    expect(hard).toMatchObject({ weight: 30, reps: 10, reason: 'hard', text: 'Było ciężej niż chcesz — powtórz to samo' });
    const [fail] = setTargets({ ...base, effort: 'failure', lastWorking: last, count: 1 });
    expect(fail).toMatchObject({ weight: 30, reps: 11, reason: 'reps' });
  });

  it('adds 2 reps after an easy set, or moves up when that passes the range', () => {
    const [a] = setTargets({ ...base, lastWorking: [{ weight: 30, reps: 10, rir: 5 }], count: 1 });
    expect(a).toMatchObject({ weight: 30, reps: 12, reason: 'easy', text: 'Ostatnio 10 i było lekko — dorzuć 2' });
    const [b] = setTargets({ ...base, lastWorking: [{ weight: 30, reps: 11, rir: 5 }], count: 1 });
    expect(b).toMatchObject({ weight: 32.5, reps: 8, reason: 'easy' });
    expect(b.text).toBe('Ostatnio 11 i było lekko — weź 2,5 kg więcej i zacznij od 8');
  });

  it('never adds weight from 0 (bodyweight): +1 rep instead', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 0, reps: 12 }], count: 1 });
    expect(t).toMatchObject({ weight: 0, reps: 13, reason: 'reps' });
  });

  it('keeps the weight and adds 1 rep just below the range', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 30, reps: 7 }], count: 1 });
    expect(t).toMatchObject({ weight: 30, reps: 8, reason: 'below', text: 'Ostatnio 7 — poniżej zakresu, dorzuć 1' });
  });

  it('copies the last set target for extra sets', () => {
    const t = setTargets({
      ...base,
      lastWorking: [
        { weight: 30, reps: 10 },
        { weight: 30, reps: 9 },
        { weight: 30, reps: 8 },
      ],
      count: 4,
    });
    expect(t).toHaveLength(4);
    expect(t[3]).toEqual({ weight: t[2].weight, reps: t[2].reps, reason: 'copy', text: 'Jak poprzednia seria' });
  });

  it('without history every set gets the first-time advice', () => {
    expect(setTargets({ ...base, lastWorking: [], count: 3 }).map((t) => t.reason)).toEqual(['first', 'first', 'first']);
  });
});

describe('effortOf', () => {
  it('is unknown without RIR', () => {
    expect(effortOf(undefined, 'close')).toBe('unknown');
  });
  it('classifies by band', () => {
    expect(effortOf(0, 'close')).toBe('hard');
    expect(effortOf(1, 'close')).toBe('ok');
    expect(effortOf(4, 'close')).toBe('easy');
    expect(effortOf(0, 'failure')).toBe('ok');
    expect(effortOf(2, 'failure')).toBe('easy');
  });
});

describe('isStagnating', () => {
  const s = [{ weight: 30, reps: 10 }, { weight: 30, reps: 9 }];
  it('is true after 4 identical sessions', () => {
    expect(isStagnating([s, s, s, s])).toBe(true);
  });
  it('needs at least 4 sessions', () => {
    expect(isStagnating([s, s, s])).toBe(false);
  });
  it('is false when the newest session progressed', () => {
    expect(isStagnating([[{ weight: 30, reps: 11 }, s[1]], s, s, s])).toBe(false);
  });
});

describe('deloadWeight', () => {
  it('lowers ~10% rounded down to the step', () => {
    expect(deloadWeight(62.5, 2.5)).toBe(55);
    expect(deloadWeight(20, 2.5)).toBe(17.5);
    expect(deloadWeight(0, 2.5)).toBe(0);
  });
});

describe('EFFORT_OPTIONS', () => {
  it('has the three targets', () => {
    expect(EFFORT_OPTIONS.map((o) => o.value)).toEqual(['failure', 'close', 'reserve']);
  });
});

describe('timeTargets', () => {
  it('adds 5 s to the last duration per set', () => {
    const t = timeTargets({ lastDurations: [40, 35], count: 3 });
    expect(t.map((x) => x.durationSec)).toEqual([45, 40, 40]);
    expect(t[0].text).toBe('Ostatnio 0:40 — spróbuj 0:45');
    expect(t[2].text).toBe('Jak poprzednia seria');
  });
  it('uses targetSec or 30 without history', () => {
    expect(timeTargets({ lastDurations: [], count: 2, targetSec: 45 })).toEqual([
      { durationSec: 45, text: '' },
      { durationSec: 45, text: '' },
    ]);
    expect(timeTargets({ lastDurations: [], count: 1 })[0].durationSec).toBe(30);
  });
});

describe('setTargets: too heavy → lighter weight', () => {
  it('2+ reps under the range: Epley estimate for repsMin, rounded down to the step', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 60, reps: 4 }], count: 1 });
    expect(t).toEqual({ weight: 52.5, reps: 8, reason: 'heavy', text: 'Ostatnio 4 — za ciężko. Weź 52,5 kg i zrób 8' });
  });
  it('1 under and rated hard also goes lighter; 1 under without a rating adds a rep', () => {
    const [hard] = setTargets({ ...base, lastWorking: [{ weight: 60, reps: 7, rir: 0 }], count: 1 });
    expect(hard).toMatchObject({ weight: 57.5, reps: 8, reason: 'heavy' });
    const [plain] = setTargets({ ...base, lastWorking: [{ weight: 60, reps: 7 }], count: 1 });
    expect(plain).toMatchObject({ weight: 60, reps: 8, reason: 'below' });
  });
  it('dumbbells with step 2 and a 3–5 strength range', () => {
    const [db] = setTargets({ ...base, step: 2, lastWorking: [{ weight: 20, reps: 5 }], count: 1 });
    expect(db).toMatchObject({ weight: 18, reps: 8 });
    const [str] = setTargets({ ...base, repsMin: 3, repsMax: 5, lastWorking: [{ weight: 100, reps: 1 }], count: 1 });
    expect(str).toMatchObject({ weight: 92.5, reps: 3 });
    const [str2] = setTargets({ ...base, repsMin: 3, repsMax: 5, lastWorking: [{ weight: 100, reps: 2 }], count: 1 });
    expect(str2).toMatchObject({ weight: 100, reps: 3, reason: 'below' });
  });
  it('0 reps logged still gives a lighter weight', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 60, reps: 0 }], count: 1 });
    expect(t).toMatchObject({ weight: 45, reps: 8 });
  });
  it('bodyweight below the range cannot go lighter: +1 rep', () => {
    const [t] = setTargets({ ...base, lastWorking: [{ weight: 0, reps: 5 }], count: 1 });
    expect(t).toMatchObject({ weight: 0, reps: 6, reason: 'below' });
  });
});

describe('lighterWeight', () => {
  it('is at least one step lighter and never 0 or less', () => {
    expect(lighterWeight(60, 7, 8, 2.5)).toBe(57.5);
    expect(lighterWeight(10, 6, 8, 2)).toBe(8);
    expect(lighterWeight(2, 6, 8, 2)).toBeNull();
    expect(lighterWeight(0, 3, 8, 2.5)).toBeNull();
  });
});

describe('setTargets: owner decisions kept', () => {
  it('owner example: 6–10, 30×10 ×3 → 32,5 × 6 per set', () => {
    const t = setTargets({ ...base, repsMin: 6, repsMax: 10, lastWorking: [30, 30, 30].map((w) => ({ weight: w, reps: 10 })), count: 3 });
    expect(t.map((x) => [x.weight, x.reps])).toEqual([[32.5, 6], [32.5, 6], [32.5, 6]]);
  });
  it('mixed weights: each set from its own last result', () => {
    const t = setTargets({
      ...base, repsMin: 6, repsMax: 8,
      lastWorking: [{ weight: 35, reps: 8 }, { weight: 35, reps: 6 }, { weight: 30, reps: 5 }],
      count: 3,
    });
    expect(t.map((x) => [x.weight, x.reps])).toEqual([[37.5, 6], [35, 7], [30, 6]]);
  });
});

describe('setTargets: bodyweight far past the range', () => {
  it('up to 2 over the top: +1 rep; 3+ over: add the step as load and start at repsMin', () => {
    const [a] = setTargets({ ...base, lastWorking: [{ weight: 0, reps: 14 }], count: 1 });
    expect(a).toMatchObject({ weight: 0, reps: 15, reason: 'reps' });
    const [b] = setTargets({ ...base, lastWorking: [{ weight: 0, reps: 15 }], count: 1 });
    expect(b).toEqual({
      weight: 2.5, reps: 8, reason: 'load',
      text: 'Ostatnio 15 — sporo ponad zakres. Dodaj 2,5 kg (pas lub kamizelka) i zacznij od 8',
    });
  });
});

describe('setTargets: first time', () => {
  it('advice text for the first set, nothing to apply', () => {
    const t = setTargets({ ...base, lastWorking: [], count: 2 });
    expect(t[0]).toMatchObject({ reason: 'first', text: 'Pierwszy raz — dobierz ciężar na 8–12 powt. z 1–2 w zapasie' });
    expect(t[1].reason).toBe('first');
    expect(setTargets({ ...base, effort: 'reserve', repsMin: 10, repsMax: 10, lastWorking: [], count: 1 })[0].text)
      .toBe('Pierwszy raz — dobierz ciężar na 10 powt. z 2–3 w zapasie');
    expect(setTargets({ ...base, effort: 'failure', lastWorking: [], count: 1 })[0].text)
      .toBe('Pierwszy raz — dobierz ciężar tak, by 8–12 powt. było do upadku');
  });
  it('after set 1 today: stay at its weight, lighter when too heavy, heavier when far too light', () => {
    const stay = setTargets({ ...base, lastWorking: [], count: 2, today: [{ weight: 40, reps: 10 }] });
    expect(stay[1]).toEqual({ weight: 40, reps: 10, reason: 'today', text: 'Jak seria 1 — zostań przy 40 kg' });
    const heavy = setTargets({ ...base, lastWorking: [], count: 2, today: [{ weight: 40, reps: 5 }] });
    expect(heavy[1]).toMatchObject({ weight: 35, reps: 8, text: 'Seria 1 dziś za ciężka — weź 35 kg i zrób 8' });
    const light = setTargets({ ...base, lastWorking: [], count: 2, today: [{ weight: 40, reps: 16 }] });
    expect(light[1]).toMatchObject({ weight: 42.5, reps: 8, text: 'Seria 1 dziś: 16 powt., za lekko — weź 42,5 kg' });
  });
});

describe('setTargets: sets done today', () => {
  const hist = (...reps: number[]) => reps.map((r) => ({ weight: 60, reps: r }));
  it('set 1 hard today → set 2 repeats last time, no +1', () => {
    const t = setTargets({ ...base, lastWorking: hist(10, 9), count: 2, today: [{ weight: 60, reps: 10, rir: 0 }] });
    expect(t[1]).toEqual({ weight: 60, reps: 9, reason: 'today', text: 'Seria 1 dziś wyszła ciężko — zostań przy 60 kg' });
  });
  it('set 1 missed its target → set 2 no more than set 1 did', () => {
    const t = setTargets({ ...base, lastWorking: hist(10, 10), count: 2, today: [{ weight: 60, reps: 8 }] });
    expect(t[1]).toEqual({ weight: 60, reps: 8, reason: 'today', text: 'Seria 1 dziś: 8 powt. — zostań przy 60 kg' });
  });
  it('normal drop-off (1 short of target) changes nothing', () => {
    const t = setTargets({ ...base, lastWorking: hist(10, 9), count: 2, today: [{ weight: 60, reps: 10 }] });
    expect(t[1]).toMatchObject({ weight: 60, reps: 10, reason: 'reps' });
  });
  it('set 1 at the new weight was too heavy → set 2 lighter instead of +step', () => {
    const t = setTargets({ ...base, lastWorking: hist(12, 12), count: 2, today: [{ weight: 62.5, reps: 5 }] });
    expect(t[1]).toEqual({ weight: 57.5, reps: 8, reason: 'today', text: 'Seria 1 dziś za ciężka — weź 57,5 kg i zrób 8' });
  });
  it('set 1 hard at the top → set 2 keeps today’s weight instead of +step', () => {
    const t = setTargets({ ...base, lastWorking: hist(12, 12), count: 2, today: [{ weight: 60, reps: 11, rir: 0 }] });
    expect(t[1]).toMatchObject({ weight: 60, reps: 11, reason: 'today' });
  });
  it('set 1 easy and on target → set 2 one more rep', () => {
    const t = setTargets({ ...base, lastWorking: hist(10, 9), count: 2, today: [{ weight: 60, reps: 11, rir: 5 }] });
    expect(t[1]).toEqual({ weight: 60, reps: 11, reason: 'today', text: 'Seria 1 dziś poszła lekko — spróbuj o 1 więcej' });
  });
  it('bodyweight hard today → stay at the reps', () => {
    const t = setTargets({ ...base, lastWorking: [{ weight: 0, reps: 10 }, { weight: 0, reps: 9 }], count: 2, today: [{ weight: 0, reps: 8, rir: 0 }] });
    expect(t[1]).toMatchObject({ weight: 0, reps: 8, text: 'Seria 1 dziś wyszła ciężko — zostań przy 8 powt.' });
  });
  it('a set planned lighter than today’s set is left alone', () => {
    const t = setTargets({
      ...base, lastWorking: [{ weight: 60, reps: 10 }, { weight: 50, reps: 10 }], count: 2, today: [{ weight: 60, reps: 6 }],
    });
    expect(t[1]).toMatchObject({ weight: 50, reps: 11, reason: 'reps' });
  });
});

describe('isStagnating: fixes', () => {
  const s = [{ weight: 60, reps: 8 }];
  it('a lighter session (deload) is a fresh start, so the hint does not return', () => {
    expect(isStagnating([[{ weight: 54, reps: 8 }], s, s, s])).toBe(false);
  });
  it('never for sets without weight', () => {
    const bw = [{ weight: 0, reps: 10 }];
    expect(isStagnating([bw, bw, bw, bw])).toBe(false);
  });
});
