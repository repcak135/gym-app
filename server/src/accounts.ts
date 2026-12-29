// Friends' ranking accounts on D1. The phone derives a PBKDF2 key from the password and sends only
// that key; we store SHA-256(serverSalt || key). Session tokens are stored only as SHA-256.

export interface RankEnv {
  DB: D1Database;
  /** Encrypted cloud backups (ciphertext only). */
  BACKUPS: R2Bucket;
  /** Secret: admin scripts (reset / remove a member). */
  ADMIN_TOKEN?: string;
  /** Secret: HMAC key for the fake salts of unknown nicks (separate from ADMIN_TOKEN). */
  SALT_SECRET?: string;
  /** Optional secret: when set, joining needs this code. */
  JOIN_CODE?: string;
}

export const ITERATIONS = 300_000;
export const NICK_RE = /^[A-Za-z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż_-]{3,20}$/;
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 2_000_000;
const FAIL_WINDOW_MS = 15 * 60_000;
const FAILS_PER_NICK = 5;
const FAILS_PER_IP = 20;
const JOINS_PER_IP_HOUR = 5;
/** Week rows are dropped after ~3 months; month rows are kept as history (≤ 12 rows a year per member). */
const SCORE_MAX_AGE_MS = 92 * 24 * 3600_000;
/** The ranking launched in November 2026 (0.9.20): no month before it is stored or listed. */
export const RANK_FIRST_MONTH = '2026-11';
/** Past months a phone may send in one request (3 years). */
const MAX_HISTORY_MONTHS = 36;
const SESSION_MAX_AGE_MS = 365 * 24 * 3600_000;

type Member = {
  id: number;
  nick: string;
  client_salt: string;
  iterations: number;
  server_salt: string;
  hash: string;
  must_change: number;
  share_workouts: number;
  share_bench: number;
};

export type Res = { status: number; body?: unknown };
const ok = (body?: unknown): Res => ({ status: body === undefined ? 204 : 200, body });
const fail = (status: number, error?: string): Res => ({ status, body: error ? { error } : undefined });

// ---------- helpers ----------

const enc = new TextEncoder();

function hex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Records one attempt for `key` only if fewer than `max` happened in the last hour. One statement, so
 *  parallel requests cannot all read the same count and pass (SQLite runs writes one at a time). */
export async function takeAttempt(db: D1Database, key: string, now: number, max: number): Promise<number | null> {
  const row = await db
    .prepare('INSERT INTO attempts (key, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM attempts WHERE key = ?1 AND at > ?3) < ?4 RETURNING rowid AS id')
    .bind(key, now, now - 3600_000, max)
    .first<{ id: number }>();
  return row ? row.id : null; // the attempt's rowid (always ≥ 1), so a caller can give it back
}

export async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

export function randomHex(bytes: number): string {
  return hex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Nick as typed (NFC, trimmed) and the key used for uniqueness. null when invalid. */
export function normNick(v: unknown): { nick: string; lower: string } | null {
  if (typeof v !== 'string') return null;
  const nick = v.normalize('NFC').trim();
  // Latin letters with Polish diacritics only: no look-alike letters from other scripts (impersonation).
  if (!NICK_RE.test(nick)) return null;
  return { nick, lower: nick.toLocaleLowerCase('pl') };
}

export const isB64u = (v: unknown, min: number, max: number): v is string => typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9_-]+$/.test(v);
export const isKey = (v: unknown): v is string => isB64u(v, 43, 43); // 32 bytes
export const isSalt = (v: unknown): v is string => isB64u(v, 22, 22); // 16 bytes
export const isIterations = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= MIN_ITERATIONS && (v as number) <= MAX_ITERATIONS;
const isWeek = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(v);
const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
/** "YYYY-MM" of the server clock (UTC), shifted by `by` months. */
export function utcMonth(now: number, by = 0): string {
  const d = new Date(now);
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1));
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
}
const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;

async function fakeSalt(lower: string, secret: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(`salt:${lower}`))).slice(0, 16);
  let s = '';
  for (const x of mac) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function passwordHash(serverSalt: string, key: string): Promise<string> {
  return sha256Hex(`${serverSalt}:${key}`);
}

async function newSession(db: D1Database, memberId: number, now: number): Promise<string> {
  const token = randomHex(16);
  await db.prepare('INSERT INTO sessions (token_hash, member_id, created_at, last_used) VALUES (?, ?, ?, ?)').bind(await sha256Hex(token), memberId, now, now).run();
  return token;
}

async function fails(db: D1Database, key: string, now: number): Promise<number> {
  const r = await db.prepare('SELECT COUNT(*) AS n FROM attempts WHERE key = ? AND at > ?').bind(key, now - FAIL_WINDOW_MS).first<{ n: number }>();
  return r?.n ?? 0;
}

const memberView = (m: Member) => ({ nick: m.nick, shareWorkouts: !!m.share_workouts, shareBench: !!m.share_bench, mustChange: !!m.must_change });

export async function memberByToken(db: D1Database, auth: string | null, now: number): Promise<Member | null> {
  const token = (auth ?? '').replace(/^Bearer /, '');
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const th = await sha256Hex(token);
  const m = await db
    .prepare('SELECT m.* FROM sessions s JOIN members m ON m.id = s.member_id WHERE s.token_hash = ? AND s.last_used > ?')
    .bind(th, now - SESSION_MAX_AGE_MS)
    .first<Member>();
  if (m) await db.prepare('UPDATE sessions SET last_used = ? WHERE token_hash = ?').bind(now, th).run();
  return m;
}

// ---------- routes ----------

export type RankRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown>;
  auth: string | null;
  ip: string;
  now: number;
};

export async function rankRoute(r: RankRequest, env: RankEnv): Promise<Res | null> {
  const db = env.DB;
  const { body: b, now } = r;
  const ipKey = await sha256Hex(`ip:${r.ip}`);
  const route = `${r.method} ${r.path}`;

  switch (route) {
    case 'GET /account/salt': {
      const n = normNick(r.query.get('nick'));
      if (!n) return fail(400);
      const m = await db.prepare('SELECT client_salt, iterations FROM members WHERE nick_lower = ?').bind(n.lower).first<Member>();
      // Unknown nick: a stable fake salt, so this endpoint does not tell which nicks exist (login then fails with 401).
      if (m) return ok({ salt: m.client_salt, iterations: m.iterations });
      // Without the secret: a plain 404 (never a constant key).
      return env.SALT_SECRET ? ok({ salt: await fakeSalt(n.lower, env.SALT_SECRET), iterations: ITERATIONS }) : fail(404);
    }

    case 'POST /account/join': {
      if (env.JOIN_CODE && !sameSecret(String(b.code ?? ''), env.JOIN_CODE)) return fail(403, 'code');
      const n = normNick(b.nick);
      if (!n || !isSalt(b.salt) || !isIterations(b.iterations) || !isKey(b.key)) return fail(400);
      // Taken before the insert in one statement, so parallel joins cannot all pass; a taken nick gives it back.
      const attempt = await takeAttempt(db, `join:${ipKey}`, now, JOINS_PER_IP_HOUR);
      if (attempt === null) return fail(429);
      const giveBack = () => db.prepare('DELETE FROM attempts WHERE rowid = ?').bind(attempt).run();
      const exists = await db.prepare('SELECT 1 AS x FROM members WHERE nick_lower = ?').bind(n.lower).first();
      if (exists) { await giveBack(); return fail(409, 'nick'); }
      const serverSalt = randomHex(16);
      let res: D1Result;
      try {
        res = await db
          .prepare(
            'INSERT INTO members (nick, nick_lower, client_salt, iterations, server_salt, hash, share_workouts, share_bench, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          )
          .bind(n.nick, n.lower, b.salt, b.iterations, serverSalt, await passwordHash(serverSalt, b.key), b.shareWorkouts ? 1 : 0, b.shareBench ? 1 : 0, now)
          .run();
      } catch {
        await giveBack();
        return fail(409, 'nick'); // two joins with the same nick at once: the UNIQUE index wins
      }
      const token = await newSession(db, Number(res.meta.last_row_id), now);
      return ok({ token, nick: n.nick });
    }

    case 'POST /account/login': {
      const n = normNick(b.nick);
      if (!n || !isKey(b.key)) return fail(400);
      // Record the attempt BEFORE checking (parallel guesses cannot slip past the limit), count it,
      // and remove it again only after a correct password.
      const nickKey = `nick:${n.lower}`;
      const ipK = `ip:${ipKey}`;
      const [a1, a2] = await db.batch([
        db.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').bind(nickKey, now),
        db.prepare('INSERT INTO attempts (key, at) VALUES (?, ?)').bind(ipK, now),
        db.prepare('DELETE FROM attempts WHERE at < ?').bind(now - 3600_000),
      ]);
      const mine = db.prepare('DELETE FROM attempts WHERE rowid IN (?, ?)').bind(a1.meta.last_row_id, a2.meta.last_row_id);
      if ((await fails(db, nickKey, now)) > FAILS_PER_NICK || (await fails(db, ipK, now)) > FAILS_PER_IP) {
        // A refused attempt does not extend the lock: it ends 15 minutes after the 5th wrong password.
        await mine.run();
        return fail(429);
      }
      const m = await db.prepare('SELECT * FROM members WHERE nick_lower = ?').bind(n.lower).first<Member>();
      // Same work for an unknown nick, so timing does not tell which nicks exist.
      const h = await passwordHash(m?.server_salt ?? 'x', b.key);
      if (!m || !sameSecret(h, m.hash)) return fail(401);
      await mine.run();
      return ok({ token: await newSession(db, m.id, now), ...memberView(m) });
    }

    case 'POST /admin/reset':
    case 'POST /admin/remove': {
      const token = (r.auth ?? '').replace(/^Bearer /, '');
      if (!env.ADMIN_TOKEN || !sameSecret(token, env.ADMIN_TOKEN)) return fail(401);
      const n = normNick(b.nick);
      if (!n) return fail(400);
      const m = await db.prepare('SELECT id FROM members WHERE nick_lower = ?').bind(n.lower).first<{ id: number }>();
      if (!m) return fail(404);
      if (route === 'POST /admin/remove') {
        await deleteMember(env, m.id);
        return ok();
      }
      // A member with cloud backup keys needs admin-recover.mjs, which re-wraps the backup key too.
      if (await hasBackupKeys(db, m.id)) return fail(409, 'cloud');
      if (!isSalt(b.salt) || !isIterations(b.iterations) || !isKey(b.key)) return fail(400);
      const serverSalt = randomHex(16);
      await db.batch([
        db
          .prepare('UPDATE members SET client_salt = ?, iterations = ?, server_salt = ?, hash = ?, must_change = 1 WHERE id = ?')
          .bind(b.salt, b.iterations, serverSalt, await passwordHash(serverSalt, b.key), m.id),
        db.prepare('DELETE FROM sessions WHERE member_id = ?').bind(m.id),
        db.prepare("DELETE FROM attempts WHERE key = ?").bind(`nick:${n.lower}`),
      ]);
      return ok();
    }
  }

  // Everything below needs a session.
  const authed = ['GET /account/me', 'POST /account/password', 'POST /account/sharing', 'DELETE /account/session', 'DELETE /account', 'POST /scores', 'GET /ranking'];
  if (!authed.includes(route)) return null;
  const m = await memberByToken(db, r.auth, now);
  if (!m) return fail(401);

  switch (route) {
    case 'GET /account/me':
      return ok(memberView(m));

    case 'POST /account/password': {
      // The session token proves ownership ("Zapomniałem hasła" on a logged-in phone).
      if (!isSalt(b.salt) || !isIterations(b.iterations) || !isKey(b.key)) return fail(400);
      // With cloud backup, the backup key wrapped with the new password changes in the same batch,
      // so the login and the backup can never get out of step. Apps before 0.9.23 do not send it.
      const cloud = await hasBackupKeys(db, m.id);
      if (cloud && !isPwWrapped(b.pwWrapped)) return fail(409, 'update');
      // The id of the wrapped key is required since 0.9.48: an old key (cloud backup switched on again on
      // another phone) would make the current backups unreadable after the next login. Older apps get 409.
      if (cloud && typeof b.keyId !== 'string') return fail(409, 'update');
      if (cloud) {
        const k = await db.prepare('SELECT key_id FROM backup_keys WHERE member_id = ?').bind(m.id).first<{ key_id: string }>();
        if (k?.key_id !== b.keyId) return fail(409, 'keys');
      }
      const serverSalt = randomHex(16);
      const keep = await sha256Hex((r.auth ?? '').replace(/^Bearer /, ''));
      const stmts = [
        db
          .prepare('UPDATE members SET client_salt = ?, iterations = ?, server_salt = ?, hash = ?, must_change = 0 WHERE id = ?')
          .bind(b.salt, b.iterations, serverSalt, await passwordHash(serverSalt, b.key), m.id),
        db.prepare('DELETE FROM sessions WHERE member_id = ? AND token_hash != ?').bind(m.id, keep),
      ];
      if (cloud) stmts.push(db.prepare('UPDATE backup_keys SET pw_wrapped = ?, updated_at = ? WHERE member_id = ?').bind(b.pwWrapped as string, now, m.id));
      await db.batch(stmts);
      return ok();
    }

    case 'POST /account/sharing': {
      // A switch that was not sent keeps its value in the database (0.9.48+ sends only the changed one;
      // two phones may change one each at the same moment).
      const flag = (v: unknown) => (v === undefined ? null : v ? 1 : 0);
      const w = flag(b.shareWorkouts);
      const be = flag(b.shareBench);
      const stmts = [
        db.prepare('UPDATE members SET share_workouts = COALESCE(?, share_workouts), share_bench = COALESCE(?, share_bench) WHERE id = ?').bind(w, be, m.id),
      ];
      if (w === 0) stmts.push(db.prepare("DELETE FROM scores WHERE member_id = ? AND metric = 'workouts'").bind(m.id));
      if (be === 0) stmts.push(db.prepare('DELETE FROM records WHERE member_id = ?').bind(m.id));
      await db.batch(stmts);
      const v = await db.prepare('SELECT * FROM members WHERE id = ?').bind(m.id).first<Member>();
      return ok({ shareWorkouts: !!v?.share_workouts, shareBench: !!v?.share_bench });
    }

    case 'DELETE /account/session':
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex((r.auth ?? '').replace(/^Bearer /, ''))).run();
      return ok();

    case 'DELETE /account':
      await deleteMember(env, m.id);
      return ok();

    case 'POST /scores': {
      if (!isWeek(b.week) || !isMonth(b.month)) return fail(400);
      const stmts: D1PreparedStatement[] = [];
      // 0.9.48: a phone without the account's whole history (logged in with no backup to restore) only raises results.
      const partial = b.partial === true;
      const put = (metric: string, period: string, value: unknown, max: number) => {
        if (value === undefined || value === null) {
          if (!partial) stmts.push(db.prepare('DELETE FROM scores WHERE member_id = ? AND metric = ? AND period = ?').bind(m.id, metric, period));
        } else if (count(value, max)) {
          stmts.push(
            db
              .prepare(
                `INSERT INTO scores (member_id, metric, period, value, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (member_id, metric, period) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at${partial ? ' WHERE excluded.value > scores.value' : ''}`,
              )
              .bind(m.id, metric, period, Math.round(value * 100) / 100, now),
          );
        }
      };
      // The phone always sends its current truth; a missing value removes the row (an edit can lower a score).
      // Month rows never expire, so the phone's month must be the server's month ±1 (time zones,
      // a wrong clock): a made-up future month cannot pile up rows. Otherwise only the week is stored.
      const monthOk = b.month >= utcMonth(now, -1) && b.month <= utcMonth(now, 1);
      if (m.share_workouts) {
        put('workouts', b.week, b.workoutsWeek, 100);
        if (monthOk) put('workouts', b.month, b.workoutsMonth, 400);
        // 0.9.30+: past months from RANK_FIRST_MONTH on, so earlier months can be browsed. Only rows whose
        // value changed are written (a resend of the same history costs reads, not writes).
        const h = b.history;
        if (monthOk && h && typeof h === 'object' && !Array.isArray(h)) {
          const entries = Object.entries(h as Record<string, unknown>).filter(
            ([k, v]) => isMonth(k) && k >= RANK_FIRST_MONTH && k < String(b.month) && count(v, 400),
          );
          for (const [period, v] of entries.slice(-MAX_HISTORY_MONTHS)) {
            stmts.push(
              db
                .prepare(
                  `INSERT INTO scores (member_id, metric, period, value, updated_at) VALUES (?, 'workouts', ?, ?, ?) ON CONFLICT (member_id, metric, period) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at WHERE excluded.value ${partial ? '>' : '!='} scores.value`,
                )
                .bind(m.id, period, Math.round((v as number) * 100) / 100, now),
            );
          }
        }
      }
      if (m.share_bench && b.benchOff !== true) {
        // All-time best bench DOTS: one row per member; a missing value removes it (an edit can lower it).
        if (b.benchBest === undefined || b.benchBest === null) {
          if (!partial) stmts.push(db.prepare("DELETE FROM records WHERE member_id = ? AND exercise = 'bench'").bind(m.id));
        } else if (count(b.benchBest, 1000)) {
          stmts.push(
            db
              .prepare(
                `INSERT INTO records (member_id, exercise, value, updated_at) VALUES (?, 'bench', ?, ?) ON CONFLICT (member_id, exercise) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at${partial ? ' WHERE excluded.value > records.value' : ''}`,
              )
              .bind(m.id, Math.round(b.benchBest * 100) / 100, now),
          );
        }
      }
      // Only week rows expire; month rows are the history the Miesiąc view browses.
      stmts.push(db.prepare("DELETE FROM scores WHERE period LIKE '%-W%' AND updated_at < ?").bind(now - SCORE_MAX_AGE_MS));
      await db.batch(stmts);
      return ok();
    }

    case 'GET /ranking': {
      const week = r.query.get('week');
      const month = r.query.get('month');
      if (!isWeek(week) || !isMonth(month)) return fail(400);
      const workouts = async (period: string) =>
        (
          await db
            .prepare(
              "SELECT m.nick AS nick, COALESCE(s.value, 0) AS value FROM members m LEFT JOIN scores s ON s.member_id = m.id AND s.metric = 'workouts' AND s.period = ? WHERE m.share_workouts = 1 ORDER BY value DESC, m.nick_lower LIMIT 200",
            )
            .bind(period)
            .all<{ nick: string; value: number }>()
        ).results;
      const bench = (
        await db
          .prepare(
            "SELECT m.nick AS nick, r.value AS value FROM records r JOIN members m ON m.id = r.member_id WHERE r.exercise = 'bench' AND m.share_bench = 1 ORDER BY r.value DESC, m.nick_lower LIMIT 200",
          )
          .all<{ nick: string; value: number }>()
      ).results;
      // 0.9.30+: `view` = a past month to browse (only members who share workouts AND have a row for it,
      // so an app that never sent that month does not show a false 0), and `firstMonth` = the earliest
      // month with data, so the month picker lists nothing before the ranking existed.
      const view = r.query.get('view');
      const first = await db
        .prepare(
          "SELECT MIN(s.period) AS p FROM scores s JOIN members m ON m.id = s.member_id WHERE s.metric = 'workouts' AND s.period NOT LIKE '%-W%' AND s.period >= ? AND m.share_workouts = 1",
        )
        .bind(RANK_FIRST_MONTH)
        .first<{ p: string | null }>();
      const extra: Record<string, unknown> = { firstMonth: first?.p ?? null };
      if (isMonth(view) && view !== month) {
        extra.view = {
          month: view,
          workouts: (
            await db
              .prepare(
                "SELECT m.nick AS nick, s.value AS value FROM scores s JOIN members m ON m.id = s.member_id WHERE s.metric = 'workouts' AND s.period = ? AND m.share_workouts = 1 ORDER BY s.value DESC, m.nick_lower LIMIT 200",
              )
              .bind(view)
              .all<{ nick: string; value: number }>()
          ).results,
        };
      }
      // week.bench / month.bench stay as empty lists so 0.9.20 apps keep working until they update.
      return ok({ me: m.nick, week: { workouts: await workouts(week), bench: [] }, month: { workouts: await workouts(month), bench: [] }, bench, ...extra });
    }
  }
  return null;
}

export async function hasBackupKeys(db: D1Database, memberId: number): Promise<boolean> {
  return !!(await db.prepare('SELECT 1 AS x FROM backup_keys WHERE member_id = ?').bind(memberId).first());
}

/** A password-wrapped backup key as the app sends it (JSON, v:1, kind 'pw'). */
export function isPwWrapped(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const w = JSON.parse(v) as Record<string, unknown>;
    return w.v === 1 && w.kind === 'pw' && isSalt(w.salt) && isIterations(w.iterations) && isB64u(w.iv, 16, 16) && isB64u(w.ct, 43, 80);
  } catch {
    return false;
  }
}

/** Removes a member everywhere: scores, record, sessions, cloud backups (R2 objects too) and keys. */
export async function deleteMember(env: RankEnv, id: number): Promise<void> {
  const db = env.DB;
  const objects = (await db.prepare('SELECT object_key FROM backups WHERE member_id = ?').bind(id).all<{ object_key: string }>()).results.map((r) => r.object_key);
  if (objects.length) await env.BACKUPS.delete(objects);
  await db.batch([
    db.prepare('DELETE FROM backups WHERE member_id = ?').bind(id),
    db.prepare('DELETE FROM backup_keys WHERE member_id = ?').bind(id),
    db.prepare('DELETE FROM scores WHERE member_id = ?').bind(id),
    db.prepare('DELETE FROM records WHERE member_id = ?').bind(id),
    db.prepare('DELETE FROM sessions WHERE member_id = ?').bind(id),
    db.prepare('DELETE FROM members WHERE id = ?').bind(id),
  ]);
}
