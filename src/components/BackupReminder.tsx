import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/db';
import { getSettings } from '../data/settings';
import { S } from '../i18n';
import { backupReminderDue, snoozeBackupReminder } from '../data/backup';
import { useMakeBackup } from '../data/backupShare';
import BackupStatusText from './BackupStatusText';
import { backupButtonLabel, daysAgo } from '../pages/backupFormat';
import { cloudStatusText } from '../pages/CloudPage';
import '../pages/PlansPage.css';
import '../pages/ImportPage.css';
import '../pages/BackupPage.css';

/** Start-screen banner: no backup yet or the last one is older than 14 days. */
export default function BackupReminder() {
  const { status, run } = useMakeBackup();
  const state = useLiveQuery(async () => {
    const s = await getSettings();
    const hasWorkouts = (await db.workouts.count()) > 0;
    return { s, due: backupReminderDue(s, hasWorkouts) };
  }, []);

  // Keep the banner while showing the result of a backup made from it.
  if (!state || (!state.due && status.kind !== 'done')) return null;
  const last = state.s.lastBackupAt;

  return (
    <section className="bk-banner" aria-label={S.data.backup.reminderAria}>
      {status.kind === 'done' ? (
        <BackupStatusText status={status} />
      ) : (
        <>
          <p className="bk-banner__title">{S.data.backup.reminderTitle}</p>
          <p className="bk-banner__text">
            {state.s.cloudOn && state.s.cloudLastAt ? (
              cloudStatusText(state.s.cloudLastAt) // the reminder is about an old cloud backup
            ) : (
              <>
                {last ? S.data.backup.lastBackup(daysAgo(last)) : S.data.backup.noBackupYet} {S.data.backup.dataOnlyHere}
              </>
            )}
          </p>
          <div className="bk-banner__actions">
            <button type="button" className="plan-btn plan-btn--primary" disabled={status.kind === 'busy'} onClick={() => void run()}>
              {backupButtonLabel(status)}
            </button>
            <button type="button" className="plan-btn" onClick={() => void snoozeBackupReminder()}>
              {S.data.backup.later}
            </button>
          </div>
          <BackupStatusText status={status} />
        </>
      )}
    </section>
  );
}
