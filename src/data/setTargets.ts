import { formatKg } from './progression';
import { formatDuration } from './measure';
import { S } from '../i18n';

/** How close to failure the owner wants to train (AppSettings.effortTarget). */
export type EffortTarget = 'failure' | 'close' | 'reserve';
/**
 * heavy = too heavy last time, go lighter; load = bodyweight far past the range, add load;
 * today = changed by a set done earlier today; first = no history (text only, nothing to apply).
 */
export type TargetReason = 'none' | 'reps' | 'easy' | 'top' | 'hard' | 'below' | 'copy' | 'heavy' | 'load' | 'today' | 'first';
export interface SetTarget {
  weight: number;
  reps: number;
  reason: TargetReason;
  text: string;
}

export const EFFORT_OPTIONS: { value: EffortTarget; label: string; hint: string }[] = [
  { value: 'failure', label: S.workout.effort.failure.label, hint: S.workout.effort.failure.hint },
  { value: 'close', label: S.workout.effort.close.label, hint: S.workout.effort.close.hint },
  { value: 'reserve', label: S.workout.effort.reserve.label, hint: S.workout.effort.reserve.hint },
];

/** Reps in reserve (low, high) that count as "just right" for each target. */
const BANDS: Record<EffortTarget, [number, number]> = {
  failure: [0, 0],
  close: [1, 2],
  reserve: [2, 3],
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function effortOf(rir: number | undefined, effort: EffortTarget): 'easy' | 'ok' | 'hard' | 'unknown' {
  if (rir === undefined) return 'unknown';
  const [low, high] = BANDS[effort];
  if (rir >= high + 2) return 'easy';
  if (rir < low) return 'hard';
  return 'ok';
}

type Done = { weight: number; reps: number; rir?: number };
interface Opts {
  repsMin: number;
  repsMax: number;
  step: number;
  effort: EffortTarget;
}

/** Bodyweight sets this many reps past the top of the range get an "add load" hint. */
export const BODYWEIGHT_EXTRA = 3;

const kgOrReps = (weight: number, reps: number) => (weight > 0 ? `${formatKg(weight)} kg` : S.workout.targets.repsWord(reps));

/** Too heavy: 2+ reps under the range, or under it and rated hard. Only with a weight to take off. */
function tooHeavy(r: Done, o: Opts): boolean {
  if (r.weight <= 0 || r.reps >= o.repsMin) return false;
  return r.reps <= o.repsMin - 2 || effortOf(r.rir, o.effort) === 'hard';
}

/**
 * Weight that should allow repsMin: Epley estimate (w × (1 + reps/30)) brought back to repsMin,
 * rounded down to the step and at least one step lighter. null when that leaves nothing on the bar.
 */
export function lighterWeight(weight: number, reps: number, repsMin: number, step: number): number | null {
  if (weight <= 0) return null;
  const est = (weight * (1 + Math.max(0, reps) / 30)) / (1 + repsMin / 30);
  const s = step > 0 ? step : 2.5;
  const down = round2(Math.floor(round2(est / s) + 1e-9) * s);
  const w = Math.min(down, round2(weight - s));
  return w > 0 ? w : null;
}

function targetFor(r: Done, o: Opts): SetTarget {
  const { repsMin, repsMax, step } = o;
  const feel = effortOf(r.rir, o.effort);
  const top = (reason: TargetReason, text: string): SetTarget => ({
    weight: round2(r.weight + step),
    reps: repsMin,
    reason,
    text,
  });

  if (tooHeavy(r, o)) {
    const w = lighterWeight(r.weight, r.reps, repsMin, step);
    if (w !== null) {
      return { weight: w, reps: repsMin, reason: 'heavy', text: S.workout.targets.tooHeavy(r.reps, formatKg(w), repsMin) };
    }
  }
  if (feel === 'hard' && r.reps >= repsMin) {
    return { weight: r.weight, reps: r.reps, reason: 'hard', text: S.workout.targets.harder };
  }
  if (r.reps < repsMin) {
    return { weight: r.weight, reps: r.reps + 1, reason: 'below', text: S.workout.targets.below(r.reps) };
  }
  if (r.reps >= repsMax) {
    if (r.weight > 0) {
      return top('top', S.workout.targets.top(r.reps, formatKg(step), repsMin));
    }
    if (r.reps >= repsMax + BODYWEIGHT_EXTRA) {
      return {
        weight: round2(step),
        reps: repsMin,
        reason: 'load',
        text: S.workout.targets.addLoad(r.reps, formatKg(step), repsMin),
      };
    }
    return { weight: 0, reps: r.reps + 1, reason: 'reps', text: S.workout.targets.addOne(r.reps) };
  }
  if (feel === 'easy') {
    if (r.reps + 2 > repsMax && r.weight > 0) {
      return top('easy', S.workout.targets.easyUp(r.reps, formatKg(step), repsMin));
    }
    return { weight: r.weight, reps: r.reps + 2, reason: 'easy', text: S.workout.targets.easyAddTwo(r.reps) };
  }
  return {
    weight: r.weight,
    reps: Math.min(repsMax, r.reps + 1),
    reason: 'reps',
    text: S.workout.targets.repsAddOne(r.reps),
  };
}

/**
 * Adjusts the target of a set after set n (1-based) was done today.
 * - too heavy today → lighter weight for repsMin;
 * - harder than wanted → no progress: this set's result from last time, capped by today's set;
 * - fewer reps than its target → no more weight or reps than that set had;
 * - easy and on target → 1 more rep (up to the top of the range).
 * Only when it changes the target, and never for a set planned lighter than today's set.
 */
function adjustForToday(
  t: SetTarget,
  d: Done,
  prevTarget: SetTarget | undefined,
  last: Done | undefined,
  n: number,
  o: Opts,
): SetTarget {
  if (t.weight < d.weight) return t;
  const feel = effortOf(d.rir, o.effort);
  if (tooHeavy(d, o)) {
    const w = lighterWeight(d.weight, d.reps, o.repsMin, o.step);
    if (w !== null) {
      return { weight: w, reps: o.repsMin, reason: 'today', text: S.workout.targets.todayHeavy(n, formatKg(w), o.repsMin) };
    }
  }
  const missed = prevTarget !== undefined && prevTarget.reps > d.reps && prevTarget.weight <= d.weight;
  if (feel === 'hard' || missed) {
    const weight = d.weight;
    let reps = Math.min(t.weight === d.weight ? t.reps : Infinity, d.reps);
    if (feel === 'hard' && last && last.weight === weight) reps = Math.min(reps, last.reps);
    if (weight === t.weight && reps === t.reps) return t;
    const what = kgOrReps(weight, reps);
    const text = feel === 'hard' ? S.workout.targets.todayHard(n, what) : S.workout.targets.todayFewer(n, d.reps, what);
    return { weight, reps, reason: 'today', text };
  }
  if (feel === 'easy' && t.weight === d.weight && t.reps < o.repsMax && (prevTarget === undefined || d.reps >= prevTarget.reps)) {
    return { weight: t.weight, reps: t.reps + 1, reason: 'today', text: S.workout.targets.todayEasy(n) };
  }
  return t;
}

/** First set with an exercise never done before: how to pick the weight (no values to apply). */
function firstTimeText(o: Opts): string {
  const range = o.repsMin === o.repsMax ? `${o.repsMin}` : `${o.repsMin}–${o.repsMax}`;
  const [low, high] = BANDS[o.effort];
  return o.effort === 'failure' ? S.workout.targets.firstFailure(range) : S.workout.targets.first(range, `${low}–${high}`);
}

/**
 * Target for a set after today's set n when there is no history: stay at that weight,
 * go lighter when it was too heavy, add a step when it went past the range by a lot.
 */
function firstTimeAfter(d: Done, n: number, o: Opts): SetTarget {
  if (tooHeavy(d, o)) {
    const w = lighterWeight(d.weight, d.reps, o.repsMin, o.step);
    if (w !== null) {
      return { weight: w, reps: o.repsMin, reason: 'today', text: S.workout.targets.todayHeavy(n, formatKg(w), o.repsMin) };
    }
  }
  if (d.weight > 0 && d.reps >= o.repsMax + BODYWEIGHT_EXTRA) {
    const w = round2(d.weight + o.step);
    return { weight: w, reps: o.repsMin, reason: 'today', text: S.workout.targets.todayLight(n, d.reps, formatKg(w)) };
  }
  const reps = Math.max(o.repsMin, Math.min(o.repsMax, d.reps));
  return { weight: d.weight, reps, reason: 'today', text: S.workout.targets.todayStay(n, kgOrReps(d.weight, reps)) };
}

/**
 * One target per planned working set. Each is based on the same-index set last time, then on the
 * set just before it if that one is done today. No history: a "how to start" hint for the first set.
 */
export function setTargets(opts: {
  lastWorking: Done[];
  count: number;
  repsMin: number;
  repsMax: number;
  step: number;
  effort: EffortTarget;
  /** Today's working sets by index; a value only for completed ones. */
  today?: (Done | undefined)[];
}): SetTarget[] {
  const { lastWorking, count, today = [] } = opts;
  const out: SetTarget[] = [];
  for (let i = 0; i < count; i++) {
    const done = i > 0 ? today[i - 1] : undefined;
    let t: SetTarget;
    if (lastWorking.length === 0) {
      t = done
        ? firstTimeAfter(done, i, opts)
        : { weight: 0, reps: opts.repsMin, reason: 'first', text: firstTimeText(opts) };
    } else if (i < lastWorking.length) t = targetFor(lastWorking[i], opts);
    else {
      const prev = out[i - 1];
      t = { weight: prev.weight, reps: prev.reps, reason: 'copy', text: S.workout.targets.likePrevious };
    }
    if (done && lastWorking.length > 0) t = adjustForToday(t, done, out[i - 1], lastWorking[i], i, opts);
    out.push(t);
  }
  return out;
}

/** Hold targets: last per-set duration +5 s; no history → targetSec ?? 30. */
export function timeTargets(opts: {
  lastDurations: number[];
  count: number;
  targetSec?: number;
}): { durationSec: number; text: string }[] {
  const { lastDurations, count } = opts;
  const out: { durationSec: number; text: string }[] = [];
  for (let i = 0; i < count; i++) {
    if (lastDurations.length === 0) {
      out.push({ durationSec: opts.targetSec ?? 30, text: '' });
    } else if (i < lastDurations.length) {
      const last = lastDurations[i];
      out.push({ durationSec: last + 5, text: S.workout.targets.timeTry(formatDuration(last), formatDuration(last + 5)) });
    } else {
      out.push({ durationSec: out[i - 1].durationSec, text: S.workout.targets.likePrevious });
    }
  }
  return out;
}

/** Distance / cardio sets repeat last time's values. */
export function repeatText(hasHistory: boolean): string {
  return hasHistory ? S.workout.targets.likeLast : '';
}

/**
 * Sessions newest first (working sets only): true when the 3 newest brought no progress over the one before.
 * A lighter set counts as a fresh start (a deload or "too heavy" step down), not as stagnation, so the hint
 * does not come back right after taking weight off. Never for sets without weight (nothing to take off).
 */
export function isStagnating(sessions: { weight: number; reps: number }[][]): boolean {
  if (sessions.length < 4) return false;
  if (!sessions[0].some((s) => s.weight > 0)) return false;
  for (let k = 0; k < 3; k++) {
    const cur = sessions[k];
    const prev = sessions[k + 1];
    for (let i = 0; i < cur.length; i++) {
      const p = prev[i];
      if (!p) continue; // no earlier set to compare with: no progress
      if (cur[i].weight !== p.weight || cur[i].reps > p.reps) return false;
    }
  }
  return true;
}

/** About 10% lighter, rounded down to a multiple of the step. */
export function deloadWeight(weight: number, step: number): number {
  if (weight <= 0 || step <= 0) return Math.max(0, weight);
  const n = Math.floor(round2((weight * 0.9) / step) + 1e-9);
  return Math.max(0, round2(n * step));
}
