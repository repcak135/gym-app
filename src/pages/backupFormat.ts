import type { BackupStatus } from '../data/backupShare';
import { locale, S } from '../i18n';

export function formatBackupDate(t: number): string {
  return new Date(t).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function daysAgo(t: number, now = Date.now()): string {
  const d = Math.floor((now - t) / 86_400_000);
  if (d <= 0) return S.data.backup.today;
  if (d === 1) return S.data.backup.yesterday;
  return S.data.backup.daysAgo(d);
}

export function backupButtonLabel(status: BackupStatus): string {
  if (status.kind === 'busy') return S.data.backup.busy;
  if (status.kind === 'ready') return S.data.backup.savePlain;
  return S.data.backup.make;
}
