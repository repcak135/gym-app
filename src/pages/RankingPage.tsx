import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { db } from '../data/db';
import { S } from '../i18n';
import { saveBodyEntry } from '../data/body';
import type { Sex } from '../data/dots';
import type { AppSettings } from '../data/types';
import Segmented from '../components/stats/Segmented';
import DotsHelpSheet from '../ranking/DotsHelpSheet';
import { CloudRestoreHint } from './CloudPage';
import { api, ApiError, type Ranking, type Row } from '../ranking/api';
import { adoptSharing, changePassword, errorText, joinRanking, loginRanking, MIN_PASSWORD, NICK_RE, signOutLocally } from '../ranking/account';
import { hasBodyWeight, isoWeekKey, monthKey } from '../ranking/scores';
import { RANK_SENT_EVENT, syncScores } from '../ranking/RankingSync';
import { monthLabel, pickerMonths, weekDays } from '../ranking/periods';
import './PlansPage.css';
import './StatsPage.css';
import '../components/Sheet.css';
import './RankingPage.css';

const SEEN_KEY = 'gym.rankSeen';
/** Ranking screen: reload when the app comes back after this long, and poll friends' results this often. */
const RANK_REFRESH_GAP_MS = 15_000;
const RANK_POLL_MS = 60_000;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtPoints = (v: number) => v.toFixed(1).replace('.', ',');

/** Statystyki › Ranking: optional friends' ranking (workouts and bench DOTS points). */
export default function RankingPage() {
  const settings = useLiveQuery(async () => (await db.settings.get('app')) ?? null, []);
  const [mustChange, setMustChange] = useState(false);
  const askNewPassword = useCallback(() => setMustChange(true), []);
  if (settings === undefined) return null;
  return (
    <article className="rank">
      <Link to="/statystyki" className="plan-back" aria-label={S.data.ranking.backAria}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.data.ranking.backLabel}
      </Link>
      <h1>{S.data.ranking.title}</h1>
      {!settings?.rankToken ? (
        <JoinOrLogin settings={settings} onMustChange={askNewPassword} />
      ) : mustChange ? (
        <NewPassword token={settings.rankToken} onDone={() => setMustChange(false)} forced />
      ) : (
        <Tables settings={settings} onMustChange={askNewPassword} />
      )}
    </article>
  );
}

function SexPick({ value, onChange }: { value: Sex | undefined; onChange: (s: Sex) => void }) {
  return (
    <fieldset className="rank-fieldset">
      <legend>{S.data.ranking.sexLegend}</legend>
      <label className="rank-choice">
        <input type="radio" name="rank-sex" checked={value === 'm'} onChange={() => onChange('m')} />{S.data.ranking.male}
      </label>
      <label className="rank-choice">
        <input type="radio" name="rank-sex" checked={value === 'f'} onChange={() => onChange('f')} />{S.data.ranking.female}
      </label>
    </fieldset>
  );
}

function JoinOrLogin({ settings, onMustChange }: { settings: AppSettings | null; onMustChange: () => void }) {
  const [mode, setMode] = useState<'join' | 'login'>('join');
  const [nick, setNick] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [sex, setSex] = useState<Sex | undefined>(settings?.rankSex);
  const [shareWorkouts, setShareWorkouts] = useState(true);
  const [shareBench, setShareBench] = useState(true);
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = useLiveQuery(() => db.body.toArray(), []);
  const needsWeight = mode === 'join' && shareBench && body !== undefined && !hasBodyWeight(body);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const n = nick.normalize('NFC').trim();
    if (!NICK_RE.test(n)) return setError(S.data.ranking.nickRule);
    if (password.length < MIN_PASSWORD) return setError(S.data.ranking.passwordShort(MIN_PASSWORD));
    if (mode === 'join' && password !== password2) return setError(S.data.ranking.passwordsDiffer);
    if (!sex) return setError(S.data.ranking.pickSex);
    if (mode === 'join' && !shareWorkouts && !shareBench) return setError(S.data.ranking.pickShare);
    const kg = Number(weight.replace(',', '.'));
    if (needsWeight && !(kg >= 30 && kg <= 300)) return setError(S.data.ranking.enterWeight);
    setBusy(true);
    try {
      if (mode === 'join') {
        await joinRanking({ nick: n, password, sex, shareWorkouts, shareBench });
        if (needsWeight) await saveBodyEntry({ date: today(), values: { weight: kg } });
      } else if (await loginRanking({ nick: n, password, sex })) onMustChange();
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  };

  return (
    <form className="rank-form" onSubmit={(e) => void submit(e)}>
      <p className="rank-intro">
        {S.data.ranking.intro}
      </p>
      <Segmented
        label={S.data.ranking.accountLabel}
        options={[
          { key: 'join', label: S.data.ranking.join },
          { key: 'login', label: S.data.ranking.haveAccount },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
      />
      <label className="name-sheet__label">
        {S.data.ranking.nick}
        <input className="name-sheet__input" value={nick} onChange={(e) => setNick(e.target.value)} autoComplete="username" maxLength={20} />
      </label>
      <label className="name-sheet__label">
        {S.data.ranking.passwordMin(MIN_PASSWORD)}
        <input
          className="name-sheet__input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={mode === 'join' ? 'new-password' : 'current-password'}
        />
      </label>
      {mode === 'join' && (
        <label className="name-sheet__label">
          {S.data.ranking.repeatPassword}
          <input className="name-sheet__input" type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" />
        </label>
      )}
      <SexPick value={sex} onChange={setSex} />
      {mode === 'join' && (
        <fieldset className="rank-fieldset">
          <legend>{S.data.ranking.shareLegend}</legend>
          <label className="rank-choice">
            <input type="checkbox" checked={shareWorkouts} onChange={(e) => setShareWorkouts(e.target.checked)} />{S.data.ranking.shareWorkouts}
          </label>
          <label className="rank-choice">
            <input type="checkbox" checked={shareBench} onChange={(e) => setShareBench(e.target.checked)} />{S.data.ranking.shareBench}
          </label>
        </fieldset>
      )}
      {needsWeight && (
        <label className="name-sheet__label">
          {S.data.ranking.weightLabel}
          <input className="name-sheet__input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} />
        </label>
      )}
      {error && (
        <p className="name-sheet__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary rank-submit" disabled={busy}>
        {busy ? S.data.ranking.busy : mode === 'join' ? S.data.ranking.joinRanking : S.data.ranking.login}
      </button>
      {mode === 'login' && <p className="rank-hint">{S.data.ranking.forgotHint}</p>}
    </form>
  );
}

export function NewPassword({ token, onDone, forced }: { token: string; onDone: () => void; forced?: boolean }) {
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (p1.length < MIN_PASSWORD) return setError(S.data.ranking.passwordShort(MIN_PASSWORD));
    if (p1 !== p2) return setError(S.data.ranking.passwordsDiffer);
    setBusy(true);
    setError(null);
    try {
      await changePassword(token, p1);
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) await signOutLocally();
      setError(errorText(err));
    }
    setBusy(false);
  };
  return (
    <form className="rank-form" onSubmit={(e) => void submit(e)} aria-label={S.data.ranking.newPasswordAria}>
      {forced && <p className="rank-intro">{S.data.ranking.forcedIntro}</p>}
      <label className="name-sheet__label">
        {S.data.ranking.newPasswordMin(MIN_PASSWORD)}
        <input className="name-sheet__input" type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" />
      </label>
      <label className="name-sheet__label">
        {S.data.ranking.repeatNewPassword}
        <input className="name-sheet__input" type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" />
      </label>
      {error && (
        <p className="name-sheet__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary rank-submit" disabled={busy}>
        {busy ? S.data.ranking.busy : S.data.ranking.saveNewPassword}
      </button>
    </form>
  );
}

type Seen = Record<string, number>;
function readSeen(): Seen {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Seen;
  } catch {
    return {};
  }
}

function Tables({ settings, onMustChange }: { settings: AppSettings; onMustChange: () => void }) {
  const token = settings.rankToken!;
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [data, setData] = useState<Ranking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seen] = useState(readSeen);
  const body = useLiveQuery(() => db.body.toArray(), []);
  const now = Date.now();
  const keys = { week: isoWeekKey(now), month: monthKey(now) };
  // Miesiąc view: the month shown (current by default) and the finished months fetched so far.
  const [viewMonth, setViewMonth] = useState(keys.month);
  const [past, setPast] = useState<Record<string, Row[]>>({});
  const [pastError, setPastError] = useState<string | null>(null); // the month that failed
  const [pastTry, setPastTry] = useState(0);
  useEffect(() => {
    if (viewMonth === keys.month || past[viewMonth]) return;
    let live = true;
    setPastError(null);
    api
      .ranking(token, isoWeekKey(Date.now()), monthKey(Date.now()), viewMonth)
      .then((r) => {
        if (live && r.view) setPast((p) => ({ ...p, [r.view!.month]: r.view!.workouts }));
      })
      .catch(() => live && setPastError(viewMonth));
    return () => {
      live = false;
    };
  }, [viewMonth, keys.month, past, token, pastTry]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const me = await api.me(token);
      if (me.mustChange) return onMustChange();
      await adoptSharing(me);
      await syncScores(); // own row up to date before showing the table
      setData(await api.ranking(token, isoWeekKey(Date.now()), monthKey(Date.now())));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) await signOutLocally();
      else setError(errorText(err));
    }
  }, [token, onMustChange]);

  useEffect(() => {
    void load();
  }, [load]);

  // Keep the table current while it is open: after this phone sends new scores, when the app comes
  // back to the front (iPhone resumes on this screen) and once a minute for friends' results.
  // A few small requests a minute at most, far inside the Worker's free limits.
  const lastFetch = useRef(0);
  const refresh = useCallback(async () => {
    if (document.visibilityState === 'hidden') return;
    lastFetch.current = Date.now();
    try {
      setData(await api.ranking(token, isoWeekKey(Date.now()), monthKey(Date.now())));
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) await signOutLocally();
    }
  }, [token]);
  useEffect(() => {
    lastFetch.current = Date.now();
    const onShow = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current > RANK_REFRESH_GAP_MS) {
        lastFetch.current = Date.now();
        void load();
      }
    };
    const onSent = () => void refresh();
    const timer = setInterval(() => void refresh(), RANK_POLL_MS);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener(RANK_SENT_EVENT, onSent);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener(RANK_SENT_EVENT, onSent);
    };
  }, [load, refresh]);

  // Remember the places seen now, for "↑ x" next time.
  useEffect(() => {
    if (!data) return;
    const next: Seen = { ...readSeen() };
    for (const p of ['week', 'month'] as const) {
      const i = data[p].workouts.findIndex((r) => r.nick === data.me);
      if (i >= 0) next[`${keys[p]}:workouts`] = i + 1;
    }
    const b = data.bench.findIndex((r) => r.nick === data.me);
    if (b >= 0) next['all:bench'] = b + 1;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch {
      // private mode
    }
  }, [data, keys.week, keys.month]);

  const showingPast = period === 'month' && viewMonth !== keys.month;
  const workoutRows = (d: Ranking): Row[] => (period === 'week' ? d.week.workouts : showingPast ? (past[viewMonth] ?? []) : d.month.workouts);
  const benchNeedsWeight = settings.rankShareBench && body !== undefined && !hasBodyWeight(body);
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <div className="rank-tables">
      {error && (
        <p className="name-sheet__error" role="alert">
          {error}
        </p>
      )}
      <CloudRestoreHint />
      {!data && !error && <p className="rank-hint">{S.data.ranking.loading}</p>}
      {data && (
        <>
          <Table
            title={S.data.ranking.workoutsTitle}
            rows={workoutRows(data)}
            loading={showingPast && !past[viewMonth] && pastError !== viewMonth}
            failed={showingPast && !past[viewMonth] && pastError === viewMonth ? () => setPastTry((n) => n + 1) : undefined}
            me={data.me}
            prev={showingPast ? undefined : seen[`${keys[period]}:workouts`]}
            format={(v) => String(v)}
            note={showingPast ? S.data.ranking.pastNote : undefined}
            head={
              <>
                <Segmented
                  label={S.data.ranking.periodLabel}
                  options={[
                    { key: 'week', label: S.data.ranking.week },
                    { key: 'month', label: S.data.ranking.month },
                  ]}
                  value={period}
                  onChange={setPeriod}
                />
                {period === 'week' ? (
                  <p className="rank-period" aria-live="polite">
                    {S.data.ranking.weekRange(...weekDays(now))}
                  </p>
                ) : (
                  <MonthPicker months={pickerMonths(data.firstMonth, keys.month)} value={viewMonth} onChange={setViewMonth} />
                )}
              </>
            }
          />
          <Table
            title={S.data.ranking.benchTitle}
            rows={data.bench}
            me={data.me}
            prev={seen['all:bench']}
            format={fmtPoints}
            info={
              <button type="button" className="rank-info" aria-label={S.data.ranking.howAria} onClick={() => setHelpOpen(true)}>
                <span aria-hidden="true">i</span>
              </button>
            }
            note={S.data.ranking.benchNote}
          />
        </>
      )}
      {benchNeedsWeight && (
        <p className="rank-hint">
          {S.data.ranking.needWeightPre}<Link to="/statystyki">{S.data.ranking.needWeightLink}</Link>{S.data.ranking.needWeightPost}
        </p>
      )}
      {helpOpen && <DotsHelpSheet onClose={() => setHelpOpen(false)} />}
      <p className="rank-hint">
        {S.data.ranking.signedInPre}<strong>{settings.rankNick}</strong>{S.data.ranking.signedInPost}
      </p>
    </div>
  );
}

/** ‹ Grudzień 2026 ›: steps through the months the ranking has data for (never earlier). */
function MonthPicker({ months, value, onChange }: { months: string[]; value: string; onChange: (m: string) => void }) {
  const i = Math.max(0, months.indexOf(value));
  const at = months[i] ?? value;
  return (
    <div className="rank-period rank-month">
      <button type="button" className="rank-month__btn" aria-label={S.data.ranking.prevMonth} disabled={i <= 0} onClick={() => onChange(months[i - 1])}>
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <span className="rank-month__label" aria-live="polite">
        {monthLabel(at)}
      </span>
      <button
        type="button"
        className="rank-month__btn"
        aria-label={S.data.ranking.nextMonth}
        disabled={i >= months.length - 1}
        onClick={() => onChange(months[i + 1])}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </div>
  );
}

function Table({
  title,
  rows,
  loading,
  failed,
  me,
  prev,
  format,
  note,
  head,
  info,
}: {
  title: string;
  rows: Row[];
  loading?: boolean;
  /** The rows could not be loaded ("nobody has a result" would be untrue): shows a retry. */
  failed?: () => void;
  me: string;
  prev?: number;
  format: (v: number) => string;
  note?: string;
  head?: ReactNode;
  info?: ReactNode;
}) {
  const mine = rows.findIndex((r) => r.nick === me) + 1;
  const up = prev && mine ? prev - mine : 0;
  return (
    <section className="rank-table" aria-label={title}>
      <div className="rank-table__head">
        <h2>{title}</h2>
        {info}
      </div>
      {head}
      {loading ? (
        <p className="rank-hint">{S.data.ranking.loading}</p>
      ) : failed ? (
        <p className="rank-hint" role="alert">
          {S.data.ranking.pastError}{' '}
          <button type="button" className="plan-btn" onClick={failed}>{S.data.ranking.retry}</button>
        </p>
      ) : rows.length === 0 ? (
        <p className="rank-hint">{S.data.ranking.nobody}</p>
      ) : (
        <ol>
          {rows.map((r, i) => (
            <li key={r.nick} className={r.nick === me ? 'rank-row rank-row--me' : 'rank-row'}>
              <span className="rank-row__place">{i + 1}.</span>
              <span className="rank-row__nick">{r.nick}</span>
              {r.nick === me && up !== 0 && (
                <span className={up > 0 ? 'rank-row__move rank-row__move--up' : 'rank-row__move'}>{up > 0 ? `↑ ${up}` : `↓ ${-up}`}</span>
              )}
              <span className="rank-row__value">{format(r.value)}</span>
            </li>
          ))}
        </ol>
      )}
      {note && <p className="rank-note">{note}</p>}
    </section>
  );
}
