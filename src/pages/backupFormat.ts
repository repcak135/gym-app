import type { BackupStatus } from '../data/backupShare';
import { locale, S } from '../i18n';

export function formatBackupDate(t: number): string {
  return new Date(t).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Calendar days between two moments in the phone's time zone (yesterday 16:12 → 1 at 09:04 today). */
export function calendarDaysBetween(t: number, now = Date.now()): number {
  const day = (x: number) => {
    const d = new Date(x);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((day(now) - day(t)) / 86_400_000);
}

export function daysAgo(t: number, now = Date.now()): string {
  const d = calendarDaysBetween(t, now);
  if (d <= 0) return S.data.backup.today;
  if (d === 1) return S.data.backup.yesterday;
  return S.data.backup.daysAgo(d);
}

export function backupButtonLabel(status: BackupStatus): string {
  if (status.kind === 'busy') return S.data.backup.busy;
  if (status.kind === 'ready') return S.data.backup.savePlain;
  return S.data.backup.make;
}
