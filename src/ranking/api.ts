import { PUSH_URL } from '../push/config';
import type { ScorePayload } from './scores';

/** Same Worker as the push. */
const BASE = PUSH_URL;

export class ApiError extends Error {
  status: number;
  /** Short reason the server sent, e.g. 'update', 'daily', 'full'. */
  code?: string;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
    this.name = 'ApiError';
  }
}

export type Me = { nick: string; shareWorkouts: boolean; shareBench: boolean; mustChange: boolean };
export type Row = { nick: string; value: number };
/** Workouts per period; the bench table is all-time (`bench`). */
export type Ranking = {
  me: string;
  week: { workouts: Row[] };
  month: { workouts: Row[] };
  bench: Row[];
  /** 0.9.30: earliest month with ranking data (null before anyone sent one). */
  firstMonth?: string | null;
  /** 0.9.30: the past month asked for with `view`. */
  view?: { month: string; workouts: Row[] };
};

async function call<T>(method: string, path: string, body?: object, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'text/plain' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError(0); // offline
  }
  if (!res.ok) {
    const err = new ApiError(res.status);
    try {
      err.code = ((await res.json()) as { error?: string }).error;
    } catch {
      // no body
    }
    throw err;
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const api = {
  salt: (nick: string) => call<{ salt: string; iterations: number }>('GET', `/account/salt?nick=${encodeURIComponent(nick)}`),
  join: (b: { nick: string; salt: string; iterations: number; key: string; shareWorkouts: boolean; shareBench: boolean }) =>
    call<{ token: string; nick: string }>('POST', '/account/join', b),
  login: (b: { nick: string; key: string }) => call<Me & { token: string }>('POST', '/account/login', b),
  me: (token: string) => call<Me>('GET', '/account/me', undefined, token),
  password: (token: string, b: { salt: string; iterations: number; key: string; pwWrapped?: string; keyId?: string }) => call<void>('POST', '/account/password', b, token),
  /** Only the switches being changed; the reply holds both as they are now. */
  sharing: (token: string, b: { shareWorkouts?: boolean; shareBench?: boolean }) => call<{ shareWorkouts: boolean; shareBench: boolean } | undefined>('POST', '/account/sharing', b, token),
  logout: (token: string) => call<void>('DELETE', '/account/session', undefined, token),
  leave: (token: string) => call<void>('DELETE', '/account', undefined, token),
  scores: (token: string, b: ScorePayload) => call<void>('POST', '/scores', b, token),
  ranking: (token: string, week: string, month: string, view?: string) =>
    call<Ranking>('GET', `/ranking?week=${week}&month=${month}${view && view !== month ? `&view=${view}` : ''}`, undefined, token),
};
