// In-app feedback (0.9.39): "Zgłoś błąd lub pomysł" in Ustawienia.
// The phone first sends the text and the metadata the person saw (POST /feedback → {id}), then each
// picture or screen recording in its own request (POST /feedback/<id>/file), so no single body is big.
// Free tier: ≤ 100 items a day, 5 per IP per hour, newest 300 / 180 days, ≤ 2 GB of media in R2.
import { sha256Hex, takeAttempt } from './accounts';
import { isId, newId } from './validate';

export const MAX_FEEDBACK_BODY = 16 * 1024;
export const MAX_TEXT = 2000;
export const PER_IP_HOUR = 5;
export const PER_DAY = 100;
export const KEEP_ITEMS = 300;
export const MAX_AGE_MS = 180 * 24 * 3600_000;
export const MAX_IMAGES = 3;
export const MAX_VIDEOS = 1;
/** The phone shrinks pictures to ≤ 400 KB; a little room for PNG/odd encoders. */
export const MAX_IMAGE_BYTES = 600 * 1024;
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
/** Files may follow their item only for this long (the id is the upload key). */
export const UPLOAD_WINDOW_MS = 3600_000;
export const MAX_MEDIA_BYTES = 2 * 1024 ** 3;

const TYPES: Record<string, { kind: 'image' | 'video'; ext: string }> = {
  'image/jpeg': { kind: 'image', ext: 'jpg' },
  'image/png': { kind: 'image', ext: 'png' },
  'image/webp': { kind: 'image', ext: 'webp' },
  'video/mp4': { kind: 'video', ext: 'mp4' },
  'video/webm': { kind: 'video', ext: 'webm' },
  'video/quicktime': { kind: 'video', ext: 'mov' },
};

const clean = (v: unknown, max: number, oneLine = true) => {
  if (typeof v !== 'string') return '';
  const s = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '');
  return (oneLine ? s.replace(/[\r\n\t]+/g, ' ') : s).trim().slice(0, max);
};

export type FeedbackItem = { kind: 'bug' | 'idea' | 'other'; text: string; contact: string; version: string; device: string; lang: string; screen: string };

export function parseFeedback(b: Record<string, unknown>): FeedbackItem | null {
  if (typeof b.text !== 'string' || b.text.length > MAX_TEXT + 200) return null;
  const text = clean(b.text, MAX_TEXT, false);
  if (!text) return null;
  return {
    kind: b.kind === 'bug' || b.kind === 'idea' ? b.kind : 'other',
    text,
    contact: clean(b.contact, 80),
    version: clean(b.version, 20),
    device: clean(b.device, 60),
    lang: b.lang === 'en' ? 'en' : 'pl',
    screen: clean(b.screen, 100),
  };
}

type Db = D1Database;
type Bucket = Pick<R2Bucket, 'put' | 'delete' | 'get'>;

// 0.9.48: one R2 call for up to 200 objects. Keep the keys in D1 if it fails.
export async function pruneFeedback(db: Db, r2: Bucket, now: number) {
  const { results } = await db.prepare('SELECT id FROM feedback WHERE received_at < ? ORDER BY received_at LIMIT 50')
    .bind(now - MAX_AGE_MS).all<{ id: string }>();
  if (!results.length) return;
  const ids = results.map((r) => r.id);
  const slots = ids.map(() => '?').join(',');
  const files = await db.prepare(`SELECT object_key FROM feedback_files WHERE feedback_id IN (${slots})`)
    .bind(...ids).all<{ object_key: string }>();
  if (files.results.length) await r2.delete(files.results.map((r) => r.object_key));
  await db.batch([
    db.prepare(`DELETE FROM feedback_files WHERE feedback_id IN (${slots})`).bind(...ids),
    db.prepare(`DELETE FROM feedback WHERE id IN (${slots})`).bind(...ids),
  ]);
}

/** Old items, items past the newest 300, then media past 2 GB (oldest first): rows and R2 objects. */
async function prune(db: Db, r2: Bucket, now: number): Promise<void> {
  const gone = (
    await db
      .prepare('SELECT id FROM feedback WHERE received_at < ? OR id NOT IN (SELECT id FROM feedback ORDER BY received_at DESC, rowid DESC LIMIT ?)')
      .bind(now - MAX_AGE_MS, KEEP_ITEMS)
      .all<{ id: string }>()
  ).results.map((r) => r.id);
  for (const id of gone) await removeItem(db, r2, id);
  const total = (await db.prepare('SELECT COALESCE(SUM(size), 0) AS s FROM feedback_files').first<{ s: number }>())?.s ?? 0;
  if (total <= MAX_MEDIA_BYTES) return;
  // Over the media cap: drop the files (not the text) of the oldest items until it fits.
  let over = total - MAX_MEDIA_BYTES;
  const files = (
    await db.prepare('SELECT feedback_id, n, object_key, size FROM feedback_files ORDER BY received_at ASC').all<{ feedback_id: string; n: number; object_key: string; size: number }>()
  ).results;
  const drop: typeof files = [];
  for (const f of files) {
    if (over <= 0) break;
    drop.push(f);
    over -= f.size;
  }
  if (!drop.length) return;
  await r2.delete(drop.map((f) => f.object_key));
  await db.batch(drop.map((f) => db.prepare('DELETE FROM feedback_files WHERE feedback_id = ? AND n = ?').bind(f.feedback_id, f.n)));
}

export async function removeItem(db: Db, r2: Bucket, id: string): Promise<boolean> {
  const keys = (await db.prepare('SELECT object_key FROM feedback_files WHERE feedback_id = ?').bind(id).all<{ object_key: string }>()).results.map((r) => r.object_key);
  if (keys.length) await r2.delete(keys);
  const res = await db.batch([
    db.prepare('DELETE FROM feedback_files WHERE feedback_id = ?').bind(id),
    db.prepare('DELETE FROM feedback WHERE id = ?').bind(id),
  ]);
  return (res[1]?.meta?.changes ?? 0) > 0;
}

/** 200 {id}, 400 bad body, 429 too many. */
export async function addFeedback(db: Db, r2: Bucket, b: Record<string, unknown>, ip: string, now: number): Promise<{ status: number; id?: string }> {
  const f = parseFeedback(b);
  if (!f) return { status: 400 };
  const key = `feedback:${await sha256Hex(`ip:${ip}`)}`;
  // Check and insert in one statement each, so parallel requests cannot all pass the same count.
  if (!(await takeAttempt(db, key, now, PER_IP_HOUR))) return { status: 429 };
  const id = newId();
  const row = await db
    .prepare(
      `INSERT INTO feedback (id, received_at, kind, text, contact, version, device, lang, screen)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
       WHERE (SELECT COUNT(*) FROM feedback WHERE received_at > ?10) < ?11
       RETURNING id`,
    )
    .bind(id, now, f.kind, f.text, f.contact, f.version, f.device, f.lang, f.screen, now - 24 * 3600_000, PER_DAY)
    .first<{ id: string }>();
  await db.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 3600_000).run();
  if (!row) return { status: 429 };
  await prune(db, r2, now);
  return { status: 200, id };
}

/** What a file upload may be, checked before its body is read: null = 400 (unknown type). */
export function fileType(contentType: string): { kind: 'image' | 'video'; ext: string; cap: number } | null {
  const t = TYPES[contentType.split(';')[0].trim().toLowerCase()];
  return t ? { ...t, cap: t.kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES } : null;
}

/** Before reading the body: 404 unknown id or upload window over (no bytes are read for those). */
export async function canUpload(db: Db, id: string, now: number): Promise<boolean> {
  if (!isId(id)) return false;
  const item = await db.prepare('SELECT received_at FROM feedback WHERE id = ?').bind(id).first<{ received_at: number }>();
  return !!item && now - item.received_at <= UPLOAD_WINDOW_MS;
}

/**
 * 204 stored; 400 bad type/empty; 404 unknown id or window over; 409 too many files; 413 too big.
 * The slot (number n and the per-kind count) is reserved by one INSERT … SELECT before R2 is written,
 * so parallel uploads cannot pass the 3 + 1 cap or overwrite each other's object.
 */
export async function addFile(db: Db, r2: Bucket, id: string, contentType: string, data: ArrayBuffer, now: number): Promise<number> {
  const t = fileType(contentType);
  if (!t || data.byteLength === 0) return 400;
  if (data.byteLength > t.cap) return 413;
  if (!(await canUpload(db, id, now))) return 404;
  const limit = t.kind === 'image' ? MAX_IMAGES : MAX_VIDEOS;
  let slot: { n: number; object_key: string } | null = null;
  try {
    slot = await db
      .prepare(
        `INSERT INTO feedback_files (feedback_id, n, object_key, kind, content_type, size, received_at)
         SELECT ?1, COALESCE(MAX(n), 0) + 1, 'feedback/' || ?1 || '/' || (COALESCE(MAX(n), 0) + 1) || '.' || ?2, ?3, ?4, ?5, ?6
         FROM feedback_files WHERE feedback_id = ?1
         HAVING COALESCE(SUM(kind = ?3), 0) < ?7
         RETURNING n, object_key`,
      )
      .bind(id, t.ext, t.kind, contentType, data.byteLength, now, limit)
      .first<{ n: number; object_key: string }>();
  } catch {
    return 409; // the same n taken by a parallel upload (primary key)
  }
  if (!slot) return 409;
  try {
    await r2.put(slot.object_key, data, { httpMetadata: { contentType } });
  } catch (e) {
    await db.prepare('DELETE FROM feedback_files WHERE feedback_id = ? AND n = ?').bind(id, slot.n).run();
    throw e;
  }
  await prune(db, r2, now);
  return 204;
}

/** Newest first, for server/read-feedback.mjs. */
export async function listFeedback(db: Db, limit: number, now = Date.now()) {
  const n = Math.min(Math.max(Number.isFinite(limit) ? limit : 20, 1), KEEP_ITEMS);
  const items = (
    await db
      .prepare('SELECT id, received_at AS receivedAt, kind, text, contact, version, device, lang, screen FROM feedback WHERE received_at >= ? ORDER BY received_at DESC, rowid DESC LIMIT ?')
      .bind(now - MAX_AGE_MS, n)
      .all<Record<string, unknown> & { id: string }>()
  ).results;
  if (!items.length) return [];
  const files = (
    await db
      .prepare(`SELECT feedback_id, n, kind, content_type AS contentType, size, object_key FROM feedback_files WHERE feedback_id IN (${items.map(() => '?').join(',')}) ORDER BY n`)
      .bind(...items.map((i) => i.id))
      .all<{ feedback_id: string; n: number; kind: string; contentType: string; size: number; object_key: string }>()
  ).results;
  return items.map((i) => ({
    ...i,
    files: files.filter((f) => f.feedback_id === i.id).map((f) => ({ n: f.n, kind: f.kind, contentType: f.contentType, size: f.size, ext: f.object_key.split('.').pop() })),
  }));
}

export async function fileKey(db: Db, id: string, n: number, now = Date.now()): Promise<string | null> {
  if (!isId(id) || !Number.isInteger(n)) return null;
  return (await db.prepare('SELECT object_key FROM feedback_files WHERE feedback_id = ? AND n = ? AND feedback_id IN (SELECT id FROM feedback WHERE received_at >= ?)').bind(id, n, now - MAX_AGE_MS).first<{ object_key: string }>())?.object_key ?? null;
}
