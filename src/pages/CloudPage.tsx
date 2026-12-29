import { useEffect, useState, type FormEvent } from 'react';
import { langPendingReload } from '../i18n/lang';
import { locale, S } from '../i18n';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, CloudDownload, CloudUpload } from 'lucide-react';
import { db } from '../data/db';
import { currentSummary, summarizeBackup, type BackupFile } from '../data/backup';
import { updateSettings } from '../data/settings';
import { cloudErrorText, disableCloud, downloadLatest, enableCloud, keepPhoneData, listBackups, newerLocalWorkouts, restoreFromCloud, uploadNow } from '../cloud/cloud';
import { recheckHold } from '../cloud/hold';
import { daysAgo, formatBackupDate } from './backupFormat';
import './PlansPage.css';
import './SettingsPage.css';
import '../components/Sheet.css';
import './RankingPage.css';
import './BackupPage.css';

type Counts = { workouts: number; sets: number; measurements: number; plans: number };

export function cloudStatusText(at: number | undefined, now = Date.now()): string {
  if (!at) return S.data.cloud.statusNever;
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  return S.data.cloud.status(daysAgo(at, now), time);
}

/** Ustawienia › Kopia w chmurze: switch on (password), status, send now, restore, switch off. */
export default function CloudPage() {
  const s = useLiveQuery(async () => (await db.settings.get('app')) ?? null, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (f: () => Promise<unknown>, done?: string | ((result: unknown) => string)) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const r = await f();
      if (done) setInfo(typeof done === 'function' ? done(r) : done);
    } catch (e) {
      setError(cloudErrorText(e));
    }
    setBusy(false);
  };

  if (s === undefined) return null;
  return (
    <article className="rank">
      <Link to="/ustawienia" className="plan-back" aria-label={S.data.cloud.backAria}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.data.cloud.backLabel}
      </Link>
      <h1>{S.data.cloud.title}</h1>
      {!s?.rankToken ? (
        <p className="rank-intro">
          {S.data.cloud.needAccountPre}<Link to="/statystyki/ranking">{S.data.cloud.needAccountLink}</Link>{S.data.cloud.needAccountPost}
        </p>
      ) : !s.cloudOn ? (
        <>
          {s.syncHold === 'restore' && <p className="rank-hint" role="status">{S.data.cloud.holdNoKey}</p>}
          <EnableForm busy={busy} run={run} />
        </>
      ) : s.syncHold === 'restore' ? (
        <section aria-labelledby="cloud-hold">
          <h2 id="cloud-hold" className="settings-group__title">{S.data.cloud.holdTitle}</h2>
          <p className="rank-intro">{S.data.cloud.holdText(formatBackupDate(s.cloudLastAt ?? Date.now()))}</p>
          <RestoreFromCloud busy={busy} setBusy={setBusy} setError={setError} setInfo={setInfo} />
          <KeepPhoneData busy={busy} run={run} />
          <DisableCloud busy={busy} run={run} />
        </section>
      ) : (
        <>
          <p className="rank-intro" role="status">
            {cloudStatusText(s.cloudLastAt)}
          </p>
          <p className="settings-group__hint">{S.data.cloud.autoHint}</p>
          <button type="button" className="plan-btn plan-btn--block bk-btn" disabled={busy} onClick={() => void run(uploadNow, S.data.cloud.uploaded)}>
            <CloudUpload size={20} aria-hidden="true" /> {S.data.cloud.sendNow}
          </button>
          <RestoreFromCloud busy={busy} setBusy={setBusy} setError={setError} setInfo={setInfo} />
          <label className="settings-row settings-toggle rank-toggle">
            <span className="settings-row__label">{S.data.cloud.shareStats}</span>
            <input type="checkbox" role="switch" checked={!!s.cloudShareStats} onChange={(e) => void updateSettings({ cloudShareStats: e.target.checked })} />
          </label>
          <p className="settings-group__hint">{S.data.cloud.shareStatsHint}</p>
          <DisableCloud busy={busy} run={run} />
        </>
      )}
      {error && (
        <p className="name-sheet__error" role="alert">
          {error}
        </p>
      )}
      {info && <p className="settings-deleted">{info}</p>}
    </article>
  );
}

type Run = (f: () => Promise<unknown>, done?: string | ((result: unknown) => string)) => Promise<void>;

function KeepPhoneData({ busy, run }: { busy: boolean; run: Run }) {
  const [ask, setAsk] = useState(false);
  if (!ask)
    return (
      <button type="button" className="plan-btn plan-btn--block bk-btn" disabled={busy} onClick={() => setAsk(true)}>
        {S.data.cloud.holdKeep}
      </button>
    );
  return (
    <div className="rank-leave" role="alertdialog" aria-label={S.data.cloud.holdKeep}>
      <p>{S.data.cloud.holdKeepAsk}</p>
      <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" disabled={busy} onClick={() => void run(keepPhoneData, S.data.cloud.holdDone)}>
        {S.data.cloud.holdKeepYes}
      </button>
      <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" disabled={busy} onClick={() => setAsk(false)}>
        {S.data.cloud.cancel}
      </button>
    </div>
  );
}

function EnableForm({ busy, run }: { busy: boolean; run: Run }) {
  const [password, setPassword] = useState('');
  const [share, setShare] = useState(true);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => enableCloud(password, share), (sent) => (sent ? S.data.cloud.enabled : S.data.cloud.enabledHold));
  };
  return (
    <form className="rank-form" onSubmit={submit}>
      <p className="rank-intro">
        {S.data.cloud.enableIntro}
      </p>
      <label className="name-sheet__label">
        {S.data.cloud.passwordLabel}
        <input className="name-sheet__input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      <label className="rank-choice">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />{S.data.cloud.shareStatsShort}
      </label>
      <p className="rank-hint">{S.data.cloud.shareStatsHintLater}</p>
      <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary rank-submit" disabled={busy || password.length === 0}>
        {busy ? S.data.cloud.busy : S.data.cloud.enable}
      </button>
    </form>
  );
}

function CountsTable({ cloud, phone }: { cloud: Counts; phone: Counts }) {
  const rows: [string, keyof Counts][] = [
    [S.data.cloud.rowWorkouts, 'workouts'],
    [S.data.cloud.rowSets, 'sets'],
    [S.data.cloud.rowBody, 'measurements'],
    [S.data.cloud.rowPlans, 'plans'],
  ];
  return (
    <table className="cloud-counts">
      <thead>
        <tr>
          <th />
          <th>{S.data.cloud.colCloud}</th>
          <th>{S.data.cloud.colPhone}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, k]) => (
          <tr key={k}>
            <th>{label}</th>
            <td>{cloud[k]}</td>
            <td>{phone[k]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RestoreFromCloud({
  busy,
  setBusy,
  setError,
  setInfo,
}: {
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  setInfo: (e: string | null) => void;
}) {
  const [preview, setPreview] = useState<{ file: BackupFile; at: number; phone: Counts; newer: number; others: number[] } | null>(null);
  const [saving, setSaving] = useState(false);
  // The newest backup would not open: the older ones stay reachable.
  const [fallback, setFallback] = useState<number[]>([]);

  // `wanted` = an older kept backup: the newest one may be the bad one (0.9.48).
  const open = async (wanted?: number) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const { file, at } = await downloadLatest(wanted);
      const others = (await listBackups().catch(() => [])).filter((t) => t !== at);
      setFallback([]);
      const cur = await currentSummary();
      setPreview({ file, at, phone: { workouts: cur.workouts, sets: cur.sets, measurements: cur.measurements, plans: cur.plans }, newer: await newerLocalWorkouts(at), others });
    } catch (e) {
      setPreview(null); // the message is on the page, under the sheet
      setError(cloudErrorText(e));
      const all = await listBackups().catch(() => []);
      setFallback(all.length > 1 ? all : []);
    }
    setBusy(false);
  };

  const confirm = async () => {
    if (!preview) return;
    setSaving(true);
    try {
      await restoreFromCloud(preview.file);
      setPreview(null);
      setInfo(S.data.cloud.restoredInfo);
      if (langPendingReload()) location.reload();
    } catch (e) {
      setError(cloudErrorText(e));
    }
    setSaving(false);
  };

  const sum = preview ? summarizeBackup(preview.file) : null;
  return (
    <>
      <button type="button" className="plan-btn plan-btn--block bk-btn" disabled={busy} onClick={() => void open()}>
        <CloudDownload size={20} aria-hidden="true" /> {S.data.cloud.restoreFromCloud}
      </button>
      {!preview &&
        fallback.map((t) => (
          <button key={t} type="button" className="plan-btn plan-btn--block bk-btn" disabled={busy} onClick={() => void open(t)}>
            {S.data.cloud.otherCopies}: {formatBackupDate(t)}
          </button>
        ))}
      {preview && sum && (
        <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !saving) setPreview(null); }}>
          <div role="dialog" aria-modal="true" aria-label={S.data.cloud.dialogAria} className="sheet">
            <div className="sheet__handle" aria-hidden="true" />
            <div className="confirm-sheet__body">
              <p className="confirm-sheet__title">{S.data.cloud.previewTitle(formatBackupDate(preview.at))}</p>
              <CountsTable cloud={{ workouts: sum.workouts, sets: sum.sets, measurements: sum.measurements, plans: sum.plans }} phone={preview.phone} />
              {preview.newer > 0 && (
                <p className="name-sheet__error" role="alert">
                  {S.data.cloud.newerWorkouts(preview.newer)}
                </p>
              )}
              {preview.others.map((t) => (
                <button key={t} type="button" className="plan-btn plan-btn--block bk-btn" disabled={busy || saving} onClick={() => void open(t)}>
                  {S.data.cloud.otherCopies}: {formatBackupDate(t)}
                </button>
              ))}
              <p className="action-sheet__message">{S.data.cloud.replaceWarning}</p>
              <div className="confirm-sheet__actions">
                <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" disabled={busy || saving} onClick={() => void confirm()}>
                  {saving ? S.data.cloud.saving : S.data.cloud.restore}
                </button>
                <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" disabled={saving} onClick={() => setPreview(null)}>
                  {S.data.cloud.cancel}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DisableCloud({ busy, run }: { busy: boolean; run: Run }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (busy) setAsk(false);
  }, [busy]);
  return ask ? (
    <div className="rank-leave" role="alertdialog" aria-label={S.data.cloud.disableAria}>
      <p>{S.data.cloud.disableAsk}</p>
      <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" disabled={busy} onClick={() => void run(disableCloud, S.data.cloud.disabledInfo)}>
        {S.data.cloud.disableYes}
      </button>
      <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={() => setAsk(false)}>
        {S.data.cloud.cancel}
      </button>
    </div>
  ) : (
    <button type="button" className="settings-row settings-link settings-calc settings-danger-text" onClick={() => setAsk(true)}>
      <span className="settings-row__label">{S.data.cloud.disable}</span>
    </button>
  );
}

/** One status line for screens that also show the file backup status. */
export function CloudStatusLine() {
  const s = useLiveQuery(async () => (await db.settings.get('app')) ?? null, []);
  if (!s?.cloudOn) return null;
  return <p className="settings-group__hint">{cloudStatusText(s.cloudLastAt)}</p>;
}

/** After logging in on a new phone: the way to the restore, until the user has decided (Start and Ranking). */
export function CloudRestoreHint() {
  const show = useLiveQuery(async () => {
    const s = await db.settings.get('app');
    return s?.syncHold === 'restore' ? 'hold' : s?.cloudOn && s.cloudLastAt && (await db.workouts.count()) === 0 ? 'hint' : null;
  }, []);
  if (!show) return null;
  if (show === 'hold')
    return (
      <p className="rank-hint" role="status">
        {S.data.cloud.holdHint}<Link to="/ustawienia/chmura">{S.data.cloud.holdHintLink}</Link>
      </p>
    );
  return (
    <p className="rank-hint" role="status">
      {S.data.cloud.restoreHintPre}<Link to="/ustawienia/chmura">{S.data.cloud.restoreHintLink}</Link>
    </p>
  );
}

/** Start: the restore decision is still open and nothing is being backed up until it is made (0.9.48). */
export function CloudHoldBanner() {
  const hold = useLiveQuery(async () => (await db.settings.get('app'))?.syncHold === 'restore', []);
  useEffect(() => {
    if (hold) void recheckHold();
  }, [hold]);
  if (!hold) return null;
  return (
    <section className="bk-banner" aria-label={S.data.cloud.holdTitle}>
      <p className="bk-banner__title">{S.data.cloud.holdTitle}</p>
      <p className="bk-banner__text">{S.data.cloud.holdBanner}</p>
      <div className="bk-banner__actions">
        <Link to="/ustawienia/chmura" className="plan-btn plan-btn--primary">
          {S.data.cloud.holdChoose}
        </Link>
      </div>
    </section>
  );
}
