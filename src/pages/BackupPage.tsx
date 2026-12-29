import { useState } from 'react';
import { langPendingReload } from '../i18n/lang';
import { useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Download, FileUp } from 'lucide-react';

import { getSettings } from '../data/settings';
import {
  BackupError, currentSummary, parseBackup, restoreBackup, summarizeBackup,
  type BackupFile, type BackupSummary,
} from '../data/backup';
import { useMakeBackup } from '../data/backupShare';
import { workoutsLabel } from '../data/plural';
import { S } from '../i18n';
import BackupStatusText from '../components/BackupStatusText';
import { CloudStatusLine } from './CloudPage';
import { backupButtonLabel, daysAgo, formatBackupDate } from './backupFormat';
import './PlansPage.css';
import './SettingsPage.css';
import './ImportPage.css';
import './BackupPage.css';
import '../components/Sheet.css';

function Counts({ s }: { s: Omit<BackupSummary, 'exportedAt' | 'appVersion'> }) {
  return (
    <ul className="bk-counts">
      <li><span>{S.data.backupPage.plans}</span><b>{s.plans}</b></li>
      <li><span>{S.data.backupPage.workouts}</span><b>{s.workouts}</b></li>
      <li><span>{S.data.backupPage.sets}</span><b>{s.sets}</b></li>
      <li><span>{S.data.backupPage.bodyMeasurements}</span><b>{s.measurements}</b></li>
      <li><span>{S.data.backupPage.customExercises}</span><b>{s.customExercises}</b></li>
    </ul>
  );
}

type Restore =
  | { kind: 'none' }
  | { kind: 'preview'; file: BackupFile }
  | { kind: 'confirm'; file: BackupFile }
  | { kind: 'saving'; file: BackupFile };

export default function BackupPage() {
  const navigate = useNavigate();
  const settings = useLiveQuery(() => getSettings(), []);
  const current = useLiveQuery(() => currentSummary(), []);
  const { status, run } = useMakeBackup();
  const [restore, setRestore] = useState<Restore>({ kind: 'none' });
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setRestoreError(null);
    setRestored(false);
    try {
      setRestore({ kind: 'preview', file: parseBackup(await file.text()) });
    } catch (e) {
      setRestoreError(e instanceof BackupError ? e.message : S.data.backupPage.readFailed);
    }
  };

  const doRestore = async (file: BackupFile) => {
    setRestore({ kind: 'saving', file });
    try {
      await restoreBackup(file);
      setRestore({ kind: 'none' });
      setRestored(true);
      if (langPendingReload()) location.reload();
    } catch (e) {
      setRestore({ kind: 'none' });
      setRestoreError(S.data.backupPage.restoreFailed((e as Error).message));
    }
  };

  const summary = restore.kind !== 'none' ? summarizeBackup(restore.file) : null;

  return (
    <article className="bk">
      <button
        type="button"
        className="plan-back settings-back"
        aria-label={S.data.backupPage.back}
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/ustawienia'))}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        {S.data.backupPage.back}
      </button>
      <h1>{S.data.backupPage.title}</h1>

      <section className="settings-group" aria-labelledby="bk-make">
        <h2 id="bk-make" className="settings-group__title">{S.data.backupPage.makeTitle}</h2>
        <p className="settings-group__hint">
          {/* Not true with cloud backup on (0.9.48). */}
          {settings && !settings.cloudOn && `${S.data.backupPage.localOnly} `}
          {S.data.backupPage.makeHint}
        </p>
        <p className="bk-last">
          {S.data.backupPage.lastLabel}{' '}
          <b>{settings?.lastBackupAt ? `${formatBackupDate(settings.lastBackupAt)} (${daysAgo(settings.lastBackupAt)})` : S.data.backupPage.never}</b>
        </p>
        <button
          type="button"
          className="plan-btn plan-btn--primary plan-btn--block bk-btn"
          disabled={status.kind === 'busy'}
          onClick={() => void run()}
        >
          <Download size={20} aria-hidden="true" />
          {backupButtonLabel(status)}
        </button>
        <BackupStatusText status={status} />
        <CloudStatusLine />
      </section>

      <section className="settings-group" aria-labelledby="bk-restore">
        <h2 id="bk-restore" className="settings-group__title">{S.data.backupPage.restoreTitle}</h2>
        <p className="settings-group__hint">
          {S.data.backupPage.restoreHintPre}<b>{S.data.backup.filePrefix}-…json</b>{S.data.backupPage.restoreHintPost}
        </p>
        <label className="plan-btn plan-btn--block imp-file bk-btn">
          <FileUp size={20} aria-hidden="true" />
          {S.data.backupPage.restoreTitle}
          {/* No `accept`: iOS greys out .json files for some MIME filters. */}
          <input
            type="file"
            aria-label={S.data.backupPage.fileInputAria}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void onFile(f);
            }}
          />
        </label>
        {restoreError && <p className="imp-error" role="alert">{restoreError}</p>}
        {restored && <p className="bk-ok" role="status">{S.data.backupPage.restored}</p>}
      </section>

      {restore.kind !== 'none' && summary && (
        <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget && restore.kind !== 'saving') setRestore({ kind: 'none' }); }}>
          <div role="dialog" aria-modal="true" aria-label={S.data.backupPage.dialogAria} className="sheet">
            <div className="sheet__handle" aria-hidden="true" />
            <div className="confirm-sheet__body">
              {restore.kind === 'preview' ? (
                <>
                  <p className="confirm-sheet__title">{S.data.backupPage.previewTitle(formatBackupDate(summary.exportedAt))}</p>
                  <Counts s={summary} />
                  <div className="confirm-sheet__actions">
                    <button type="button" className="confirm-sheet__btn confirm-sheet__btn--primary" onClick={() => setRestore({ kind: 'confirm', file: restore.file })}>
                      {S.data.backupPage.replaceAll}
                    </button>
                    <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={() => setRestore({ kind: 'none' })}>
                      {S.data.backupPage.cancel}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="confirm-sheet__title">{S.data.backupPage.confirmTitle}</p>
                  <p className="action-sheet__message">
                    {S.data.backupPage.confirmCurrent}{workoutsLabel(current?.workouts ?? 0)},{' '}
                    {S.data.backupPage.plansCount(current?.plans ?? 0)}, {S.data.backupPage.measurementsCount(current?.measurements ?? 0)}
                    {S.data.backupPage.confirmTail(formatBackupDate(summary.exportedAt))}
                  </p>
                  <div className="confirm-sheet__actions">
                    <button
                      type="button"
                      className="confirm-sheet__btn confirm-sheet__btn--danger"
                      disabled={restore.kind === 'saving'}
                      onClick={() => void doRestore(restore.file)}
                    >
                      {restore.kind === 'saving' ? S.data.backupPage.saving : S.data.backupPage.yesReplace}
                    </button>
                    <button
                      type="button"
                      className="confirm-sheet__btn confirm-sheet__btn--cancel"
                      disabled={restore.kind === 'saving'}
                      onClick={() => setRestore({ kind: 'none' })}
                    >
                      {S.data.backupPage.cancel}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
