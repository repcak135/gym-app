import { updateSettings } from '../data/settings';
import type { Sex } from '../data/dots';
import { api, ApiError } from './api';
import { db } from '../data/db';
import { b64u, backupKeyId, unb64u, unwrapWithPassword, wrapWithPassword } from '../cloud/crypto';
import { cloudApi } from '../cloud/api';
import { resetBaseline } from '../cloud/stats';
import { holdAfterLogin, holdWithoutBackup, type SyncHold } from '../cloud/hold';
import type { AppSettings } from '../data/types';
import { S } from '../i18n';

/** An error whose message is already the Polish text for the user. */
export class UserError extends Error {}

/** PBKDF2 iterations for new passwords (stored per member on the server, so it can be raised). */
export const ITERATIONS = 300_000;
const LAST_SENT = 'gym.rankLastSent';

export function randomSalt(): string {
  return b64u(crypto.getRandomValues(new Uint8Array(16)));
}

/** The password never leaves the phone: only this PBKDF2-SHA-256 key does (same as server/admin-lib.mjs). */
export async function deriveKey(password: string, salt: string, iterations: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64u(salt), iterations }, base, 256);
  return b64u(new Uint8Array(bits));
}

/** Same as the server: Latin letters with Polish diacritics, digits, _ and - (no look-alike scripts). */
export const NICK_RE = /^[A-Za-z0-9ĄĆĘŁŃÓŚŹŻąćęłńóśźż_-]{3,20}$/;
export const MIN_PASSWORD = 8;

export function forgetLastSent(): void {
  try {
    localStorage.removeItem(LAST_SENT);
  } catch {
    // private mode
  }
}

export function lastSent(): string | null {
  try {
    return localStorage.getItem(LAST_SENT);
  } catch {
    return null;
  }
}

export function markSent(json: string): void {
  try {
    localStorage.setItem(LAST_SENT, json);
  } catch {
    // private mode: the next start sends again
  }
}

/** Polish message for an API error. */
export function errorText(e: unknown): string {
  if (e instanceof UserError) return e.message;
  const s = e instanceof ApiError ? e.status : -1;
  if (s === 0) return S.data.rankErr.offline;
  if (s === 401) return S.data.rankErr.badLogin;
  if (s === 404) return S.data.rankErr.noNick;
  if (s === 409) return S.data.rankErr.nickTaken;
  if (s === 429) return S.data.rankErr.tooMany;
  if (s === 403) return S.data.rankErr.closed;
  return S.data.rankErr.generic;
}

async function signedIn(token: string, nick: string, sex: Sex, shareWorkouts: boolean, shareBench: boolean, more: Partial<AppSettings> = {}) {
  forgetLastSent();
  await updateSettings({ rankToken: token, rankNick: nick, rankSex: sex, rankShareWorkouts: shareWorkouts, rankShareBench: shareBench, syncHold: undefined, ...more });
}

export async function joinRanking(o: { nick: string; password: string; sex: Sex; shareWorkouts: boolean; shareBench: boolean }): Promise<void> {
  const salt = randomSalt();
  const key = await deriveKey(o.password, salt, ITERATIONS);
  const r = await api.join({ nick: o.nick.normalize('NFC').trim(), salt, iterations: ITERATIONS, key, shareWorkouts: o.shareWorkouts, shareBench: o.shareBench });
  await signedIn(r.token, r.nick, o.sex, o.shareWorkouts, o.shareBench);
}

/** Returns true when the member must set a new password first (after an admin reset). */
export async function loginRanking(o: { nick: string; password: string; sex: Sex }): Promise<boolean> {
  const nick = o.nick.normalize('NFC').trim();
  const s = await api.salt(nick);
  const key = await deriveKey(o.password, s.salt, s.iterations);
  const r = await api.login({ nick, key });
  // One write: the background sync wakes up on the token, so the hold must be there with it.
  const { cloud, hold } = await cloudAfterLogin(r.token, o.password);
  await signedIn(r.token, r.nick, o.sex, r.shareWorkouts, r.shareBench, { ...cloud, syncHold: hold });
  if (cloud) await resetBaseline();
  return r.mustChange;
}

/**
 * New phone: when the account has a cloud backup, open its key with the password just typed and keep
 * it on this phone; cloud backup is then on here too. The history already on the phone counts as sent.
 * `hold` says whether this phone may send anything before the user decides about the backup.
 */
async function cloudAfterLogin(token: string, password: string): Promise<{ cloud?: Partial<AppSettings>; hold: SyncHold }> {
  let keys;
  try {
    keys = await cloudApi.getKeys(token);
  } catch (e) {
    // 404 = no cloud backup. Anything else = unknown, so wait (recheckHold asks again).
    return { hold: e instanceof ApiError && e.status === 404 ? await holdWithoutBackup() : 'restore' };
  }
  let bk: Uint8Array<ArrayBuffer>;
  try {
    bk = await unwrapWithPassword(keys.pwWrapped, password);
  } catch {
    return { hold: 'restore' }; // should not happen (the password just logged in); never block the login for it
  }
  const s = await db.settings.get('app');
  return {
    cloud: { cloudKey: b64u(bk), cloudOn: true, cloudShareStats: s?.cloudShareStats ?? true, cloudLastAt: keys.lastBackupAt ?? undefined, cloudFingerprint: undefined },
    hold: await holdAfterLogin(token, bk, keys.lastBackupAt),
  };
}

/** With cloud backup the backup key is re-wrapped with the new password in the same request. */
export async function changePassword(token: string, password: string): Promise<void> {
  const salt = randomSalt();
  const cloudKey = (await db.settings.get('app'))?.cloudKey;
  const pwWrapped = cloudKey ? await wrapWithPassword(unb64u(cloudKey), password) : undefined;
  // The key's id goes along: a phone with an old key would otherwise lock the current backups (0.9.48).
  const keyId = cloudKey ? await backupKeyId(unb64u(cloudKey)) : undefined;
  try {
    await api.password(token, { salt, iterations: ITERATIONS, key: await deriveKey(password, salt, ITERATIONS), pwWrapped, keyId });
  } catch (e) {
    if (e instanceof ApiError && e.status === 409)
      throw new UserError(S.data.rankErr.cloudKeyMissing);
    throw e;
  }
}

/** Changes one switch. The other one is not sent: this phone may hold an old value of it (0.9.48). */
export async function updateSharing(token: string, change: { shareWorkouts?: boolean; shareBench?: boolean }): Promise<void> {
  const now = { ...change, ...(await api.sharing(token, change)) };
  forgetLastSent();
  await adoptSharing(now);
}

/** The server's switches win over what this phone remembers (they may have changed on another phone). */
export async function adoptSharing(v: { shareWorkouts?: boolean; shareBench?: boolean } | undefined): Promise<void> {
  const s = await db.settings.get('app');
  const next: Partial<AppSettings> = {};
  if (typeof v?.shareWorkouts === 'boolean' && v.shareWorkouts !== s?.rankShareWorkouts) next.rankShareWorkouts = v.shareWorkouts;
  if (typeof v?.shareBench === 'boolean' && v.shareBench !== s?.rankShareBench) next.rankShareBench = v.shareBench;
  if (Object.keys(next).length) await updateSettings(next);
}

/** Forgets the account on this phone (sex stays for the next login). */
export async function signOutLocally(): Promise<void> {
  forgetLastSent();
  await updateSettings({
    rankToken: undefined,
    rankNick: undefined,
    rankShareWorkouts: undefined,
    rankShareBench: undefined,
    // The backup key belongs to the account: it leaves the phone with it (the backups stay on the server).
    cloudKey: undefined,
    cloudOn: undefined,
    cloudLastAt: undefined,
    cloudFingerprint: undefined,
    syncHold: undefined,
  });
}

export async function logout(token: string): Promise<void> {
  await api.logout(token).catch(() => {});
  await signOutLocally();
}

export async function leaveRanking(token: string): Promise<void> {
  await api.leave(token);
  await signOutLocally();
}
