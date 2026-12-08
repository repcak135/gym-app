import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { getLang } from '../i18n';
import { setMonthPush } from './client';
import { pushConfigured } from './config';
import type { AppSettings } from '../data/types';

/** What the server last confirmed for this phone: "<push id>|<lang>" (device-only, localStorage). */
export const MONTH_PUSH_KEY = 'gym.monthPushSent';

/** The registration this phone wants: on while the rest push is on, unless switched off (0.9.34). */
export function wantedMonthPush(s: Pick<AppSettings, 'restPush' | 'pushId' | 'monthPush'> | undefined, lang: string): string | null {
  return s?.restPush && s.pushId && s.monthPush !== false ? `${s.pushId}|${lang}` : null;
}

/** Brings the server's month_push row in line with the settings; runs at start and on every change. */
export async function syncMonthPush(s: Pick<AppSettings, 'restPush' | 'pushId' | 'monthPush'> | undefined, lang: string): Promise<void> {
  const want = wantedMonthPush(s, lang);
  const sent = localStorage.getItem(MONTH_PUSH_KEY);
  if (want === sent) return;
  try {
    if (want) {
      const res = await setMonthPush(s!.pushId!, true, lang);
      if (res.ok) localStorage.setItem(MONTH_PUSH_KEY, want);
      return;
    }
    const id = sent?.split('|')[0];
    // Switched off with push still on: tell the server. Push off entirely: DELETE /subscribe already removed it.
    if (id && s?.pushId === id) {
      const res = await setMonthPush(id, false, lang);
      if (!res.ok) return;
    }
    localStorage.removeItem(MONTH_PUSH_KEY);
  } catch {
    // offline: tried again at the next start or change
  }
}

let monthQueue: Promise<unknown> = Promise.resolve();

/** Mounted once in App. */
export default function MonthPushSync() {
  const s = useLiveQuery(() => db.settings.get('app'), []);
  const key = s ? `${s.restPush}|${s.pushId}|${s.monthPush}` : null;
  useEffect(() => {
    if (key === null || !pushConfigured()) return;
    // In order: a quick off → on must not reach the server as on → off.
    const settings = s;
    monthQueue = monthQueue.then(() => syncMonthPush(settings, getLang())).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
