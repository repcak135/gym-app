import { useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { api, ApiError } from './api';
import { lastSent, markSent, signOutLocally } from './account';
import { BENCH_IDS, computeScores, monthKey } from './scores';
import { RANK_FIRST_MONTH } from './periods';
import { hasFinishedWorkout, recheckHold } from '../cloud/hold';
import { updateSettings } from '../data/settings';

/**
 * Earliest workout that counts: the current ISO week or month, and every month since the ranking
 * started (0.9.30 sends past months too, so earlier months can be browsed).
 */
function periodStart(now: number): number {
  const d = new Date(now);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
  const first = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const [y, m] = RANK_FIRST_MONTH.split('-').map(Number);
  return Math.min(monday, first, new Date(y, m - 1, 1).getTime());
}

/**
 * The scores this phone should have on the server right now, or null when not in the ranking or when
 * this phone does not hold the account's history yet (its zeros would wipe the results, 0.9.48).
 */
export async function currentScores(now = Date.now()) {
  const s = await db.settings.get('app');
  if (!s?.rankToken || s.syncHold === 'restore') return null;
  if (s.syncHold === 'empty' && !(await hasFinishedWorkout())) return null;
  const recent = await db.workouts.where('startedAt').aboveOrEqual(periodStart(now)).toArray();
  // The bench record is all-time: every flat barbell bench set ever, with its workout.
  const sets = await db.sets.where('exerciseId').anyOf([...BENCH_IDS]).toArray();
  const known = new Set(recent.map((w) => w.id));
  const missing = [...new Set(sets.map((x) => x.workoutId))].filter((id) => !known.has(id));
  const older = (await db.workouts.bulkGet(missing)).filter((w): w is NonNullable<typeof w> => !!w);
  const workouts = [...recent, ...older];
  const body = await db.body.toArray();
  const payload = computeScores({ workouts, sets, body }, now, { workouts: !!s.rankShareWorkouts, bench: !!s.rankShareBench }, s.rankSex);
  if (s.syncHold) payload.partial = true;
  return { token: s.rankToken, nick: s.rankNick ?? '', payload };
}

/** Fired after new scores reached the server; RankingPage listens and reloads its table. */
export const RANK_SENT_EVENT = 'gym:rank-sent';

// One send at a time: an older request finishing after a newer one used to overwrite the newer scores.
let queue: Promise<unknown> = Promise.resolve();

/** Sends the scores when they differ from the last successful send. Failures retry on the next change or app start. */
export function syncScores(now = Date.now()): Promise<'sent' | 'same' | 'off' | 'failed'> {
  const run = queue.then(() => syncScoresNow(now));
  queue = run.catch(() => undefined);
  return run;
}

async function syncScoresNow(now: number): Promise<'sent' | 'same' | 'off' | 'failed'> {
  await recheckHold();
  const cur = await currentScores(now);
  if (!cur) return 'off';
  // The first finished workout ends the 'empty' hold; from now on this phone may raise the results.
  if ((await db.settings.get('app'))?.syncHold === 'empty') await updateSettings({ syncHold: 'partial' });
  const json = JSON.stringify({ nick: cur.nick, ...cur.payload });
  if (json === lastSent()) return 'same';
  try {
    await api.scores(cur.token, cur.payload);
    // All data deleted or logged out while the request ran: leave nothing behind.
    if ((await db.settings.get('app'))?.rankToken !== cur.token) return 'off';
    markSent(json);
    window.dispatchEvent(new Event(RANK_SENT_EVENT)); // an open ranking table reloads
    return 'sent';
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) await signOutLocally(); // the session ended elsewhere
    return 'failed';
  }
}

/**
 * Mounted once in App. Watches workouts, sets, Ciało and the ranking settings, so finishing, editing
 * or deleting a workout, restoring a backup or a new body weight all resync (a short delay batches
 * quick edits). The month key is part of the watch so a new week or month also resyncs on start.
 * When the app is hidden (phone locked right after "Zakończ trening") a waiting send goes out at once,
 * because iOS stops timers in the background.
 */
export default function RankingSync() {
  const tick = useLiveQuery(async () => {
    const cur = await currentScores();
    return cur ? JSON.stringify(cur.payload) + monthKey(Date.now()) : null;
  }, []);
  const pending = useRef(false);
  useEffect(() => {
    if (!tick) return;
    pending.current = true;
    const t = setTimeout(() => {
      pending.current = false;
      void syncScores();
    }, 1500);
    return () => clearTimeout(t);
  }, [tick]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden' || !pending.current) return;
      pending.current = false;
      void syncScores();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);
  return null;
}
