// Samples of export files the app did not recognise (0.9.32), so a parser can be added later.
// Opt-in on the phone after the person saw the exact text; no nick, no account, no IP stored.
import { sha256Hex, takeAttempt } from './accounts';

export const MAX_SAMPLE_CHARS = 20_480;
/** Body cap for this route only (the sample plus a few short fields, JSON-escaped). */
export const MAX_SAMPLE_BODY = 64 * 1024;
export const KEEP_SAMPLES = 200;
export const SAMPLE_MAX_AGE_MS = 90 * 24 * 3600_000;
export const SAMPLES_PER_IP_HOUR = 5;
/** Free tier guard: at most this many new samples a day from everyone together. */
export const SAMPLES_PER_DAY = 50;

// Control characters are removed except tab and newlines (they belong to a CSV).
const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '').slice(0, max) : '';

export type Sample = { version: string; kind: 'csv' | 'xlsx'; app: string; sample: string };

export function parseSample(b: Record<string, unknown>): Sample | null {
  if (typeof b.sample !== 'string' || b.sample.length > MAX_SAMPLE_CHARS) return null;
  const sample = clean(b.sample, MAX_SAMPLE_CHARS);
  if (!sample.trim()) return null;
  return { version: clean(b.version, 20), kind: b.kind === 'xlsx' ? 'xlsx' : 'csv', app: clean(b.app, 60).replace(/[\r\n\t]/g, ' ').trim(), sample };
}

/** 204 stored, 400 bad body, 429 too many. */
export async function addSample(db: D1Database, b: Record<string, unknown>, ip: string, now: number): Promise<number> {
  const s = parseSample(b);
  if (!s) return 400;
  const key = `sample:${await sha256Hex(`ip:${ip}`)}`;
  if (!(await takeAttempt(db, key, now, SAMPLES_PER_IP_HOUR))) return 429;
  const row = await db
    .prepare(
      `INSERT INTO import_samples (received_at, version, kind, app, sample)
       SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM import_samples WHERE received_at > ?6) < ?7
       RETURNING id`,
    )
    .bind(now, s.version, s.kind, s.app, s.sample, now - 24 * 3600_000, SAMPLES_PER_DAY)
    .first<{ id: number }>();
  await db.batch([
    db.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 3600_000),
    db
      .prepare('DELETE FROM import_samples WHERE received_at < ? OR id NOT IN (SELECT id FROM import_samples ORDER BY id DESC LIMIT ?)')
      .bind(now - SAMPLE_MAX_AGE_MS, KEEP_SAMPLES),
  ]);
  if (!row) return 429;
  return 204;
}

export async function pruneSamples(db: D1Database, now: number) {
  await db.prepare('DELETE FROM import_samples WHERE id IN (SELECT id FROM import_samples WHERE received_at < ? LIMIT ?)')
    .bind(now - SAMPLE_MAX_AGE_MS, KEEP_SAMPLES).run();
}

/** Newest first, for server/read-import-samples.mjs. */
export async function listSamples(db: D1Database, limit: number, now = Date.now()) {
  const n = Math.min(Math.max(Number.isFinite(limit) ? limit : 20, 1), KEEP_SAMPLES);
  return (
    await db
      .prepare('SELECT id, received_at AS receivedAt, version, kind, app, sample FROM import_samples WHERE received_at >= ? ORDER BY id DESC LIMIT ?')
      .bind(now - SAMPLE_MAX_AGE_MS, n)
      .all<{ id: number; receivedAt: number; version: string; kind: string; app: string; sample: string }>()
  ).results;
}
