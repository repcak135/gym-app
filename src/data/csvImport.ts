import { S } from '../i18n';
import type { Exercise, ExerciseAlias } from './types';

// Pure parsing and matching for CSV exports of other apps (no Dexie here).
// The format is detected from the header row:
// - Gym Day: Date,Workout name,Exercise,Set,Weight,Reps,Distance,Duration,Measurement unit,Notes
// - Strong:  Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
//            (Set Order "W" = warm-up, "Rest Timer" rows skipped; weight in the app's unit, read as kg
//            unless the header says "Weight (lbs)"; some versions use ";" as the separator)
// - Hevy:    "title","start_time","end_time",…,"exercise_title",…,"set_index","set_type","weight_kg"|"weight_lbs","reps",
//            "distance_km","duration_seconds","rpe"; start_time like "30 Jun 2025, 19:56"
// - Lyfta:   Title,Date,Duration,Exercise,"Superset id",Weight,Reps,Distance,Time,"Set Type" (Set Type WARMUP_SET)

export interface ImportRow {
  date: string; // as in the file, e.g. "2025-01-16 17:20:57"
  startedAt: number; // local time
  workoutName: string;
  exercise: string; // trimmed
  set: number;
  weight: number; // kg
  reps: number;
  /** Marked as a warm-up in the source app (Strong, Hevy, Lyfta). */
  warmup?: boolean;
  /** Timed sets (plank etc.) from Strong, Hevy, Lyfta. */
  durationSec?: number;
  distanceM?: number;
}

export type CsvFormat = 'gymday' | 'strong' | 'hevy' | 'lyfta';

export interface ImportWorkout {
  importKey: string;
  name: string;
  startedAt: number;
  rows: ImportRow[];
}

export class ImportFormatError extends Error {}

const LB = 0.45359237;

/** Splits CSV text into records (quotes, escaped quotes, CRLF). */
export function splitCsv(text: string, sep = ','): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      out.push(row); row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); out.push(row); }
  return out.filter((r) => r.some((f) => f.trim() !== ''));
}

/** Local time, or null for impossible dates such as 2025-02-31 (JS would roll them into March).
 *  Hours are only range-checked: a time inside the spring DST gap still imports. */
function localTime(y: number, mo: number, d: number, h: number, mi: number, sec: number): number | null {
  if (mo < 0 || mo > 11 || d < 1 || h > 23 || mi > 59 || sec > 59) return null;
  const date = new Date(y, mo, d, h, mi, sec);
  if (date.getFullYear() !== y || date.getMonth() !== mo || date.getDate() !== d) return null;
  const t = date.getTime();
  return Number.isFinite(t) ? t : null;
}

function parseDate(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(text.trim());
  if (!m) return null;
  return localTime(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Hevy: "30 Jun 2025, 19:56" (also accepts seconds and a missing comma). */
function parseHevyDate(text: string): number | null {
  const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text.trim());
  if (!m) return parseDate(text);
  const month = MONTHS.indexOf(m[2].toLowerCase());
  if (month < 0) return null;
  return localTime(+m[3], month, +m[1], +m[4], +m[5], +(m[6] ?? 0));
}

const num = (s: string | undefined) => {
  const t = (s ?? '').trim().replace(',', '.');
  if (t === '' || t.toLowerCase() === 'null') return NaN;
  return Number(t);
};

/** "75", "1:15" or "1:02:03" → seconds; NaN when empty. */
function seconds(s: string | undefined): number {
  const t = (s ?? '').trim();
  if (t.includes(':')) {
    const parts = t.split(':').map(Number);
    if (parts.some((n) => !Number.isFinite(n))) return NaN;
    return parts.reduce((acc, n) => acc * 60 + n, 0);
  }
  return num(t);
}

/** "," or ";" — whichever splits the header line into more columns. */
function detectSeparator(text: string): string {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => first.split(c).length;
  return count(';') > count(',') ? ';' : ',';
}

export function detectFormat(header: string[]): CsvFormat {
  const has = (h: string) => header.includes(h);
  if (has('exercise_title') && has('start_time')) return 'hevy';
  if (has('exercise name')) return 'strong';
  if (has('exercise') && has('set type') && has('title')) return 'lyfta';
  return 'gymday';
}

export function parseCsv(text: string): { rows: ImportRow[]; skipped: number; format: CsvFormat } {
  const records = splitCsv(text, detectSeparator(text));
  const header = (records.shift() ?? []).map((h) => h.trim().toLowerCase());
  const format = detectFormat(header);
  if (format !== 'gymday') return parseOther(records, header, format);
  const col = (name: string) => header.indexOf(name);
  const iDate = col('date');
  const iName = col('workout name');
  const iEx = col('exercise');
  const iSet = col('set');
  const iW = col('weight');
  const iR = col('reps');
  const iUnit = col('measurement unit');
  if ([iDate, iEx, iW, iR].some((i) => i < 0)) {
    throw new ImportFormatError(
      S.exercises.csv.badFormat,
    );
  }
  const rows: ImportRow[] = [];
  let skipped = 0;
  for (const r of records) {
    const date = (r[iDate] ?? '').trim();
    const startedAt = parseDate(date);
    const exercise = (r[iEx] ?? '').trim().replace(/\s+/g, ' ');
    let weight = num(r[iW]);
    const reps = num(r[iR]);
    if (startedAt === null || !exercise || !Number.isFinite(reps) || reps < 0) {
      skipped++;
      continue;
    }
    if (!Number.isFinite(weight) || weight < 0) weight = 0;
    const unit = iUnit >= 0 ? (r[iUnit] ?? '').trim().toLowerCase() : '';
    if (unit === 'lb' || unit === 'lbs') weight = Math.round(weight * LB * 100) / 100;
    const set = num(iSet >= 0 ? r[iSet] : '');
    rows.push({
      date,
      startedAt,
      workoutName: (iName >= 0 ? r[iName] : '')?.trim() || S.exercises.csv.defaultWorkout,
      exercise,
      set: Number.isFinite(set) ? set : rows.length,
      weight: Math.min(2000, Math.round(weight * 100) / 100),
      reps: Math.min(999, Math.round(reps)),
    });
  }
  return { rows, skipped, format };
}

/** Strong, Hevy and Lyfta: one row per set, columns found by name. */
function parseOther(
  records: string[][],
  header: string[],
  format: Exclude<CsvFormat, 'gymday'>,
): { rows: ImportRow[]; skipped: number; format: CsvFormat } {
  const col = (...names: string[]) => {
    for (const n of names) {
      const i = header.indexOf(n);
      if (i >= 0) return i;
    }
    return -1;
  };
  const hevy = format === 'hevy';
  const iDate = hevy ? col('start_time') : col('date');
  const iName = hevy || format === 'lyfta' ? col('title') : col('workout name');
  const iEx = hevy ? col('exercise_title') : format === 'strong' ? col('exercise name') : col('exercise');
  const iSet = hevy ? col('set_index') : format === 'strong' ? col('set order') : -1;
  const iKg = hevy ? col('weight_kg') : col('weight', 'weight (kg)');
  const iLb = hevy ? col('weight_lbs') : col('weight (lbs)', 'weight (lb)');
  const iR = col('reps');
  const iSec = hevy ? col('duration_seconds') : format === 'strong' ? col('seconds') : col('time');
  const iKm = hevy ? col('distance_km') : -1;
  const iDist = hevy ? -1 : col('distance', 'distance (meters)', 'distance (m)');
  const iType = hevy ? col('set_type') : format === 'lyfta' ? col('set type') : -1;
  if ([iDate, iEx, iR].some((i) => i < 0) || (iKg < 0 && iLb < 0)) {
    throw new ImportFormatError(S.exercises.csv.badFormat);
  }

  const rows: ImportRow[] = [];
  let skipped = 0;
  const perWorkout = new Map<string, number>();
  for (const r of records) {
    const date = (r[iDate] ?? '').trim();
    const startedAt = hevy ? parseHevyDate(date) : parseDate(date);
    const exercise = (r[iEx] ?? '').trim().replace(/\s+/g, ' ');
    const setText = iSet >= 0 ? (r[iSet] ?? '').trim() : '';
    if (/rest/i.test(setText)) continue; // Strong "Rest Timer" rows are not sets
    let reps = num(r[iR]);
    const sec = iSec >= 0 ? seconds(r[iSec]) : NaN;
    const timed = Number.isFinite(sec) && sec > 0;
    const km = iKm >= 0 ? num(r[iKm]) : NaN;
    const m = iDist >= 0 ? num(r[iDist]) : NaN;
    const distanceM = km > 0 ? Math.round(km * 1000) : m > 0 ? Math.round(m) : undefined;
    if (!Number.isFinite(reps) && (timed || (distanceM ?? 0) > 0)) reps = 0;
    if (startedAt === null || !exercise || !Number.isFinite(reps) || reps < 0) {
      skipped++;
      continue;
    }
    let weight = num(iKg >= 0 ? r[iKg] : '');
    if (!(weight > 0) && iLb >= 0) {
      const lb = num(r[iLb]);
      weight = Number.isFinite(lb) ? lb * LB : NaN;
    }
    if (!Number.isFinite(weight) || weight < 0) weight = 0;
    const type = iType >= 0 ? (r[iType] ?? '').trim().toLowerCase() : '';
    const warmup = setText.toUpperCase() === 'W' || type.startsWith('warmup') || type.startsWith('warm_up');
    const workoutName = (iName >= 0 ? r[iName] : '')?.trim() || S.exercises.csv.defaultWorkout;
    const key = `${date}|${workoutName}`;
    const n = (perWorkout.get(key) ?? 0) + 1;
    perWorkout.set(key, n);
    rows.push({
      date,
      startedAt,
      workoutName,
      exercise,
      set: n,
      weight: Math.min(2000, Math.round(weight * 100) / 100),
      reps: Math.min(999, Math.round(reps)),
      ...(warmup ? { warmup: true } : {}),
      ...(timed ? { durationSec: Math.min(86400, Math.round(sec)) } : {}),
      ...(distanceM !== undefined ? { distanceM } : {}),
    });
  }
  return { rows, skipped, format };
}

export function groupWorkouts(rows: ImportRow[]): ImportWorkout[] {
  const map = new Map<string, ImportWorkout>();
  for (const r of rows) {
    const key = `csv|${r.date}|${r.workoutName}`;
    let w = map.get(key);
    if (!w) {
      w = { importKey: key, name: r.workoutName, startedAt: r.startedAt, rows: [] };
      map.set(key, w);
    }
    w.rows.push(r);
  }
  return [...map.values()].sort((a, b) => a.startedAt - b.startedAt);
}

// ---------- name matching ----------

const SYN: Record<string, string> = {
  curls: 'curl', raises: 'raise', rows: 'row', ups: 'up', extensions: 'extension',
  crushers: 'crusher', squats: 'squat', deadlifts: 'deadlift', presses: 'press',
  flyes: 'fly', flies: 'fly', flye: 'fly', shrugs: 'shrug', dips: 'dip', lunges: 'lunge',
  bicep: 'biceps', tricep: 'triceps', hyperextensions: 'hyperextension', pulldowns: 'pulldown',
  pushdowns: 'pushdown', pullups: 'pullup', chinups: 'chinup', pushups: 'pushup',
  db: 'dumbbell', dumbbells: 'dumbbell', bb: 'barbell', kb: 'kettlebell', thrusts: 'thrust',
  kickbacks: 'kickback', calves: 'calf', crunches: 'crunch',
};
const STOP = new Set(['with', 'the', 'a', 'an', 'on', 'to', 'of', 'and', 'over', 'in']);
// Generic words count half; words that change the movement count double.
const WEAK = new Set(['machine', 'bench']);
const STRONG = new Set([
  'incline', 'decline', 'reverse', 'preacher', 'hammer', 'romanian', 'stiff', 'front',
  'seated', 'standing', 'lying', 'overhead', 'upright', 'close', 'wide', 'smith', 'assisted',
]);

export function normalizeName(name: string): string[] {
  const s = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l')
    .replace(/\s*-\s*medium grip\s*$/, '')
    .replace(/\b(pull|push|chin)[\s-]+(downs?|ups?)\b/g, '$1$2')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!s) return [];
  return s
    .split(' ')
    .map((t) => SYN[t] ?? t)
    .filter((t) => !STOP.has(t));
}

function weightedDice(a: string[], b: string[]): number {
  const A = new Set(a);
  const B = new Set(b);
  const w = (t: string) => (WEAK.has(t) ? 0.5 : STRONG.has(t) ? 2 : 1);
  let inter = 0;
  let total = 0;
  for (const t of A) { total += w(t); if (B.has(t)) inter += w(t); }
  for (const t of B) total += w(t);
  return total === 0 ? 0 : (2 * inter) / total;
}

export function matchScore(a: string, b: string): number {
  return weightedDice(normalizeName(a), normalizeName(b));
}

export interface NameMatch {
  sourceName: string;
  exerciseId: string | null;
  score: number;
  how: 'alias' | 'exact' | 'fuzzy' | 'none';
}

/** Minimum score for a fuzzy suggestion. */
export const SUGGEST_MIN = 0.5;
/** From this score a fuzzy suggestion is pre-selected; below it the name defaults to a custom exercise. */
export const PRESELECT_MIN = 0.75;
/** From this score a fuzzy match counts as "dopasowane automatycznie". */
export const AUTO_MIN = 0.85;

/** Score given to an exercise's `similar` names (pre-selected) and `maybe` names (only proposed). */
export const SIMILAR_SCORE = 0.8;
export const MAYBE_SCORE = 0.7;

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export function matchExercises(
  names: string[],
  exercises: Pick<Exercise, 'id' | 'name' | 'nameEn' | 'aka' | 'similar' | 'maybe'>[],
  aliases: ExerciseAlias[],
): NameMatch[] {
  const ids = new Set(exercises.map((e) => e.id));
  const aliasMap = new Map(aliases.filter((a) => ids.has(a.exerciseId)).map((a) => [key(a.sourceName), a.exerciseId]));
  const byName = new Map<string, string>();
  const hinted = new Map<string, { id: string; score: number }>();
  for (const e of exercises) {
    for (const n of [e.name, ...(e.nameEn ? [e.nameEn] : []), ...(e.aka ?? [])]) if (!byName.has(key(n))) byName.set(key(n), e.id);
    for (const [list, score] of [[e.similar, SIMILAR_SCORE], [e.maybe, MAYBE_SCORE]] as const) {
      for (const n of list ?? []) if (!hinted.has(key(n))) hinted.set(key(n), { id: e.id, score });
    }
  }
  // Both names compete: an English export ("Leg Press") must still find the Polish-named exercise.
  const tokens = exercises.flatMap((e) => [e.name, ...(e.nameEn ? [e.nameEn] : [])].map((n) => ({ e, n, t: normalizeName(n) })));
  return names.map((sourceName) => {
    const k = key(sourceName);
    const alias = aliasMap.get(k);
    if (alias) return { sourceName, exerciseId: alias, score: 1, how: 'alias' };
    const exact = byName.get(k);
    if (exact) return { sourceName, exerciseId: exact, score: 1, how: 'exact' };
    const hint = hinted.get(k);
    const src = normalizeName(sourceName);
    let best: { id: string; score: number; len: number } | null = null;
    for (const { e, n, t } of tokens) {
      const score = weightedDice(src, t);
      if (
        !best ||
        score > best.score + 1e-9 ||
        (Math.abs(score - best.score) < 1e-9 && n.length < best.len)
      ) {
        best = { id: e.id, score, len: n.length };
      }
    }
    if (hint && (!best || best.score < AUTO_MIN)) {
      return { sourceName, exerciseId: hint.id, score: hint.score, how: 'fuzzy' };
    }
    if (best && best.score >= SUGGEST_MIN) {
      return { sourceName, exerciseId: best.id, score: Math.round(best.score * 100) / 100, how: 'fuzzy' };
    }
    return { sourceName, exerciseId: null, score: best ? Math.round(best.score * 100) / 100 : 0, how: 'none' };
  });
}
