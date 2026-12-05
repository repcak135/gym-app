import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useParams } from 'react-router';
import { ChevronLeft, Share2 } from 'lucide-react';
import { S } from '../i18n';
import { isMonthKey } from '../data/monthSummary';
import { shareFile } from '../data/shareFile';
import { compareText, fmtKg, fmtNumber, fmtTime, loadMonthView, monthTitle, weightChange, type MonthView } from './monthView';
import { monthImageFile } from './shareImage';
import '../pages/StatsPage.css';
import './Month.css';

function Tile({ label, value, sub, wide }: { label: string; value: string; sub?: string; wide?: boolean }) {
  return (
    <div className={wide ? 'stat-tile month-page__wide' : 'stat-tile'} role="group" aria-label={label}>
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">{value}</span>
      {sub && <span className="stat-tile__sub">{sub}</span>}
    </div>
  );
}

function ShareButton({ view }: { view: MonthView }) {
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const share = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const f = file ?? (await monthImageFile(view));
      setFile(f);
      const r = await shareFile(f);
      setMsg(r === 'needs-tap' ? S.history.month.shareTapAgain : r === 'downloaded' ? S.history.month.shareSaved : null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="month-share">
      <button type="button" className="start-btn" disabled={busy} onClick={() => void share()}>
        <Share2 size={18} aria-hidden="true" style={{ marginRight: 8 }} />
        {busy ? S.history.month.sharing : S.history.month.share}
      </button>
      {msg && <p className="month-share__msg" role="status">{msg}</p>}
      <p className="month-share__note">{S.history.month.shareNote}</p>
    </div>
  );
}

/** Statystyki › Podsumowania miesięcy › one month (also opened from the Start card and the 1st-of-month push). */
export default function MonthSummaryPage() {
  const { month = '' } = useParams();
  const valid = isMonthKey(month);
  const view = useLiveQuery(() => (valid ? loadMonthView(month) : Promise.resolve(null)), [month, valid]);
  const T = S.history.month;
  return (
    <article className="month-page">
      <Link to="/statystyki/miesiace" className="month-page__back">
        <ChevronLeft size={18} aria-hidden="true" /> {T.archive}
      </Link>
      <h1>{valid ? monthTitle(month) : T.title}</h1>
      <p className="month-page__kicker">🍌 {T.title}</p>
      {view === undefined ? null : !view || view.summary.workouts === 0 ? (
        <p className="stats-muted">{T.empty}</p>
      ) : (
        <Detail view={view} />
      )}
    </article>
  );
}

function Detail({ view }: { view: MonthView }) {
  const { summary: s, names } = view;
  const T = S.history.month;
  return (
    <>
      <div className="stat-tiles">
        <Tile label={T.workouts} value={String(s.workouts)} sub={compareText(s)} />
        <Tile label={T.volume} value={fmtKg(s.volumeKg)} sub={T.volumeSub} />
        <Tile label={T.records} value={String(s.records.length)} sub={s.records.length ? undefined : T.recordsNone} />
        {s.totalSec > 0 && <Tile label={T.time} value={fmtTime(s.totalSec)} />}
        {s.bodyWeight && (
          <Tile
            label={T.bodyWeight}
            value={weightChange(s.bodyWeight.change)}
            sub={T.bodyWeightSub(fmtKg(s.bodyWeight.from), fmtKg(s.bodyWeight.to))}
          />
        )}
        {s.topExercise && (
          <Tile wide label={T.top} value={names.get(s.topExercise.exerciseId) ?? ''} sub={S.common.workouts(s.topExercise.workouts)} />
        )}
      </div>
      {s.records.length > 0 && (
        <section className="stats-card" aria-labelledby="month-records">
          <div className="stats-card__head"><h2 id="month-records">🏆 {T.recordsList}</h2></div>
          <ul className="month-records">
            {s.records.map((r) => (
              <li key={r.exerciseId}>
                <span className="month-records__what">
                  <span>{names.get(r.exerciseId)}</span>
                  <small>{r.kind === 'weight' ? T.recordWeight : T.recordE1rm}</small>
                </span>
                <span className="month-records__val">{fmtNumber(r.weight)} kg × {r.reps}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ShareButton view={view} />
    </>
  );
}
