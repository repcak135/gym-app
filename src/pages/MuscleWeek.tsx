import { useToday } from '../hooks/useNow';
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { S } from '../i18n';
import { loadStatsInput, periodRange } from '../data/stats';
import { BAND_MAX, BAND_MIN, muscleWeek, weekStartOf, type MuscleStatus } from '../data/motivation';
import { setsLabel } from '../data/plural';
import Segmented from '../components/stats/Segmented';
import './MuscleWeek.css';

/** Bar scale: the 10–20 band sits in the middle, anything above 25 fills the bar. */
const SCALE = 25;

const STATUS: Record<MuscleStatus, string> = { low: S.history.muscleWeek.statusLow, ok: '✓', high: S.history.muscleWeek.statusHigh };

const fmt = (n: number) => String(n).replace('.', S.history.dates.decimal);

let lastWeek: 'this' | 'last' = 'this';

/** Statystyki › Tydzień: working sets per muscle group against the 10–20 sets/week band. */
export default function MuscleWeek() {
  const now = useToday();
  const start = weekStartOf(now, -1);
  const end = weekStartOf(now, 1);
  const input = useLiveQuery(() => loadStatsInput({ start, end }), [start, end]);
  const [which, setWhich] = useState(lastWeek);
  const offset = which === 'this' ? 0 : -1;
  const label = periodRange('week', offset, now).label;
  const data = useMemo(() => (input ? muscleWeek(input, weekStartOf(now, offset)) : null), [input, now, offset]);

  return (
    <>
      <Segmented
        label={S.history.muscleWeek.whichWeek}
        options={[
          { key: 'this', label: S.history.muscleWeek.thisWeek },
          { key: 'last', label: S.history.muscleWeek.lastWeek },
        ]}
        value={which}
        onChange={(v) => {
          lastWeek = v;
          setWhich(v);
        }}
      />
      <h2 className="mweek__label">{label}</h2>
      {!data ? (
        <p className="stats-muted">{S.history.muscleWeek.loading}</p>
      ) : (
        <section className="stats-card" aria-labelledby="mweek-title">
          <div className="stats-card__head">
            <h2 id="mweek-title">{S.history.muscleWeek.setsPerMuscle}</h2>
          </div>
          <p className="stats-note">{S.history.muscleWeek.recommended(BAND_MIN, BAND_MAX)}</p>
          <ul className="mweek" aria-label={S.history.muscleWeek.listLabel}>
            {data.rows.map((r) => (
              <li key={r.group} className={`mweek__row mweek__row--${r.status}`}>
                <span className="mweek__name">{r.label}</span>
                <span className="mweek__val" aria-label={S.history.muscleWeek.rowLabel(r.label, fmt(r.sets), STATUS[r.status])}>
                  {fmt(r.sets)}
                </span>
                <span className="mweek__status" aria-hidden="true">{STATUS[r.status]}</span>
                <span className="mweek__bar" aria-hidden="true">
                  <span
                    className="mweek__band"
                    style={{ left: `${(BAND_MIN / SCALE) * 100}%`, width: `${((BAND_MAX - BAND_MIN) / SCALE) * 100}%` }}
                  />
                  <span className="mweek__fill" style={{ transform: `scaleX(${Math.min(1, r.sets / SCALE)})` }} />
                </span>
              </li>
            ))}
          </ul>
          {data.unmapped > 0 && (
            <p className="stats-note">
              {S.history.muscleWeek.unmapped(setsLabel(data.unmapped))}
            </p>
          )}
          <p className="stats-note">
            {S.history.muscleWeek.note}
          </p>
        </section>
      )}
    </>
  );
}
