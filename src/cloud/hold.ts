import { db } from '../data/db';
import { createBackup, parseBackup, type BackupFile } from '../data/backup';
import { updateSettings } from '../data/settings';
import { isFinished } from '../data/workouts';
import { ApiError } from '../ranking/api';
import { cloudApi } from './api';
import { decryptBackup } from './crypto';

/**
 * 'restore' = nothing is sent until the user decides; 'empty' = no finished workout yet, no ranking scores;
 * 'partial' = the account may have results this phone does not know: they are sent, but only raise the server's.
 */
export type SyncHold = 'restore' | 'empty' | 'partial' | undefined;

export async function hasFinishedWorkout(): Promise<boolean> {
  return (await db.workouts.filter(isFinished).first()) !== undefined;
}

/** No backup to compare with: this phone must not lower the account's ranking results. */
export async function holdWithoutBackup(): Promise<SyncHold> {
  return (await hasFinishedWorkout()) ? 'partial' : 'empty';
}

/** JSON with sorted keys, so the same record always gives the same text. */
function stable(v: unknown): string {
  return JSON.stringify(v, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  );
}

/** True when this phone has every record of the backup exactly as it is there (more on the phone is fine). */
export function holdsAll(phone: BackupFile['data'], cloud: BackupFile['data']): boolean {
  return (['workouts', 'sets', 'plans', 'body', 'notes', 'customExercises'] as const).every((t) => {
    const have = new Set((phone[t] as unknown[]).map(stable));
    return (cloud[t] as unknown[]).every((r) => have.has(stable(r)));
  });
}

/**
 * May this phone send its data right after logging in? A new phone used to upload its empty database
 * as the newest cloud backup and zero the ranking before the user could restore (found by a Codex
 * review, 0.9.48). The phone may send at once only when it already holds everything in the newest
 * backup (the same phone logging in again). When that cannot be checked, the user is asked.
 */
export async function holdAfterLogin(token: string, bk: Uint8Array<ArrayBuffer>, lastBackupAt: number | null): Promise<SyncHold> {
  if (!lastBackupAt) return holdWithoutBackup();
  try {
    const { data } = await cloudApi.latest(token);
    const cloud = parseBackup(await decryptBackup(data, bk)).data;
    if (!holdsAll((await createBackup()).data, cloud)) return 'restore';
    return (await hasFinishedWorkout()) ? undefined : 'empty';
  } catch {
    return 'restore';
  }
}

/** Login could not learn whether the account has a backup (no network): ask again, 404 ends the wait. */
export async function recheckHold(): Promise<void> {
  const s = await db.settings.get('app');
  if (s?.syncHold !== 'restore' || s.cloudKey || !s.rankToken) return;
  try {
    await cloudApi.getKeys(s.rankToken);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) await updateSettings({ syncHold: await holdWithoutBackup() });
  }
}
