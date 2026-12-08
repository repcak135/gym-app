import { db } from './db';
import { S } from '../i18n';
import type { BodyEntry, BodyMetric, MeasureKey } from './types';

export const BODY_METRICS: readonly { key: BodyMetric; label: string; unit: 'kg' | 'cm' | '%' }[] = [
  { key: 'weight', label: S.history.body.weight, unit: 'kg' },
  { key: 'bodyFat', label: S.history.body.bodyFat, unit: '%' },
  { key: 'neck', label: S.history.body.neck, unit: 'cm' },
  { key: 'shoulders', label: S.history.body.shoulders, unit: 'cm' },
  { key: 'chest', label: S.history.body.chest, unit: 'cm' },
  { key: 'waist', label: S.history.body.waist, unit: 'cm' },
  { key: 'hips', label: S.history.body.hips, unit: 'cm' },
  { key: 'bicepsL', label: S.history.body.bicepsL, unit: 'cm' },
  { key: 'bicepsR', label: S.history.body.bicepsR, unit: 'cm' },
  { key: 'forearmL', label: S.history.body.forearmL, unit: 'cm' },
  { key: 'forearmR', label: S.history.body.forearmR, unit: 'cm' },
  { key: 'thighL', label: S.history.body.thighL, unit: 'cm' },
  { key: 'thighR', label: S.history.body.thighR, unit: 'cm' },
  { key: 'calfL', label: S.history.body.calfL, unit: 'cm' },
  { key: 'calfR', label: S.history.body.calfR, unit: 'cm' },
];

type Values = Partial<Record<BodyMetric, number>>;
export interface SeriesPoint { date: string; at: number; value: number }

const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export async function saveBodyEntry(input: { id?: string; date: string; values: Values }): Promise<string> {
  const entry: BodyEntry = { id: input.id ?? crypto.randomUUID(), date: input.date, measurements: {} };
  let count = 0;
  for (const { key } of BODY_METRICS) {
    const v = input.values[key];
    if (!valid(v)) continue;
    count++;
    if (key === 'weight') entry.weightKg = v;
    else if (key === 'bodyFat') entry.bodyFatPct = v;
    else entry.measurements[key as MeasureKey] = v;
  }
  if (count === 0) throw new Error(S.history.body.needOneValue);
  await db.body.put(entry);
  return entry.id;
}

/** The newest body weight (by date), or undefined when none was ever entered. */
export function latestWeight(entries: BodyEntry[]): number | undefined {
  let best: BodyEntry | undefined;
  for (const e of entries) if (valid(e.weightKg) && (!best || e.date >= best.date)) best = e;
  return best?.weightKg;
}

/**
 * Quick weight from Start (0.9.31): today's entry gets the new weight and keeps its other
 * measurements; without an entry for the day a new one holds only the weight.
 */
export async function saveWeightForDay(date: string, kg: number): Promise<string> {
  if (!valid(kg)) throw new Error(S.history.body.needOneValue);
  // One transaction: two quick saves cannot both see "no entry today" and add two (Codex review, 0.9.42).
  return db.transaction('rw', db.body, async () => {
    const same = (await db.body.where('date').equals(date).toArray()).sort((a, b) => (a.id < b.id ? -1 : 1));
    const entry = same[same.length - 1];
    if (entry) {
      await db.body.update(entry.id, { weightKg: kg });
      return entry.id;
    }
    return saveBodyEntry({ date, values: { weight: kg } });
  });
}

export async function deleteBodyEntry(id: string): Promise<void> {
  await db.body.delete(id);
}

export async function listBodyEntries(): Promise<BodyEntry[]> {
  const all = await db.body.toArray();
  return all.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function entryValues(e: BodyEntry): Values {
  const out: Values = {};
  if (e.weightKg !== undefined) out.weight = e.weightKg;
  if (e.bodyFatPct !== undefined) out.bodyFat = e.bodyFatPct;
  for (const [k, v] of Object.entries(e.measurements ?? {})) {
    if (v !== undefined) out[k as MeasureKey] = v;
  }
  return out;
}

function dateToAt(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function metricSeries(entries: BodyEntry[], metric: BodyMetric): SeriesPoint[] {
  const pts: SeriesPoint[] = [];
  for (const e of entries) {
    const v = entryValues(e)[metric];
    if (v !== undefined) pts.push({ date: e.date, at: dateToAt(e.date), value: v });
  }
  // stable sort: ties keep input order
  return pts.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function metricSummary(
  entries: BodyEntry[],
  metric: BodyMetric,
  range: { start: number; end: number },
): { points: SeriesPoint[]; latest?: number; changeInPeriod?: number; changeFromStart?: number } {
  const all = metricSeries(entries, metric);
  const points = all.filter(p => p.at >= range.start && p.at < range.end);
  if (points.length === 0) return { points };
  const last = points[points.length - 1];
  const res: { points: SeriesPoint[]; latest?: number; changeInPeriod?: number; changeFromStart?: number } = {
    points,
    latest: last.value,
  };
  if (points.length >= 2) res.changeInPeriod = last.value - points[0].value;
  if (last !== all[0]) res.changeFromStart = last.value - all[0].value;
  return res;
}

export function overview(entries: BodyEntry[]): {
  metric: BodyMetric; latest: number; date: string; trend: 'up' | 'down' | 'flat' | null; changeFromStart?: number;
}[] {
  const out: ReturnType<typeof overview> = [];
  for (const { key } of BODY_METRICS) {
    const s = metricSeries(entries, key);
    if (s.length === 0) continue;
    const last = s[s.length - 1];
    let trend: 'up' | 'down' | 'flat' | null = null;
    if (s.length >= 2) {
      const prev = s[s.length - 2].value;
      trend = last.value > prev ? 'up' : last.value < prev ? 'down' : 'flat';
    }
    const item: ReturnType<typeof overview>[number] = { metric: key, latest: last.value, date: last.date, trend };
    if (s.length >= 2) item.changeFromStart = last.value - s[0].value;
    out.push(item);
  }
  return out;
}

export function formatChange(v: number, unit: 'kg' | 'cm' | '%'): string {
  const r = Math.round(v * 10) / 10;
  const abs = Math.abs(r).toFixed(1).replace(/\.0$/, '').replace('.', S.history.dates.decimal);
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return `${sign}${abs} ${unit}`;
}
