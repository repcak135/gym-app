import { useToday } from '../hooks/useNow';
import { useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Award, ChevronRight, Lock } from 'lucide-react';
import { S } from '../i18n';
import { db } from '../data/db';
import { computeBadges, exerciseBests } from '../data/badges';
import { clampGoal } from '../data/motivation';
import { getSettings } from '../data/settings';
import { loadStatsInput } from '../data/stats';
import { formatDistance, formatDuration } from '../data/measure';
import { formatKg } from '../data/progression';
import Segmented from '../components/stats/Segmented';
import { formatDay } from './planFormat';
import './PlansPage.css';
import './StatsPage.css';
import './RecordsPage.css';

let lastTab: 'badges' | 'records' = 'badges';

/** Statystyki › Rekordy i odznaki: badges earned from history and per-exercise bests. */
export default function RecordsPage() {
  const now = useToday();
  const [tab, setTab] = useState(lastTab);
  const data = useLiveQuery(async () => {
    const [input, settings] = await Promise.all([loadStatsInput(), getSettings()]);
    const bests = exerciseBests(input);
    const exercises = await db.exercises.bulkGet(bests.map((b) => b.exerciseId));
    return {
      badges: computeBadges(input, clampGoal(settings.weeklyGoal), now),
      bests: bests.map((b, i) => ({ ...b, name: exercises[i]?.name ?? S.history.recordsPage.unknownExercise })),
    };
  }, [now]);
  const earned = data ? data.badges.filter((b) => b.earnedAt !== undefined).length : 0;

  return (
    <article className="recs">
      <Link to="/statystyki" className="plan-back" aria-label={S.history.recordsPage.backToStats}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.history.recordsPage.stats}
      </Link>
      <h1>{S.history.recordsPage.title}</h1>
      <Segmented
        label={S.history.recordsPage.title}
        options={[
          { key: 'badges', label: S.history.recordsPage.tabBadges },
          { key: 'records', label: S.history.recordsPage.tabRecords },
        ]}
        value={tab}
        onChange={(t) => {
          lastTab = t;
          setTab(t);
        }}
      />
      {!data ? (
        <p className="stats-muted">{S.history.recordsPage.loading}</p>
      ) : tab === 'badges' ? (
        <>
          <p className="recs__count">
            {S.history.recordsPage.earned(earned, data.badges.length)}
          </p>
          <ul className="badges" aria-label={S.history.recordsPage.badgesLabel}>
            {data.badges.map((b) => {
              const on = b.earnedAt !== undefined;
              return (
                <li
                  key={b.id}
                  className={on ? 'badge badge--on' : 'badge'}
                  aria-label={S.history.recordsPage.badgeLabel(b.title, on)}
                >
                  <span className="badge__icon" aria-hidden="true">
                    {on ? <Award size={26} /> : <Lock size={22} />}
                  </span>
                  <strong className="badge__title">{b.title}</strong>
                  <span className="badge__desc">{b.description}</span>
                  {on ? (
                    <span className="badge__meta">{S.history.recordsPage.earnedOn(formatDay(b.earnedAt!))}</span>
                  ) : (
                    b.progress && (
                      <span className="badge__meta">
                        <span className="badge__bar" aria-hidden="true">
                          <span style={{ transform: `scaleX(${b.progress.current / b.progress.target})` }} />
                        </span>
                        {b.progress.current}/{b.progress.target}
                      </span>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : data.bests.length === 0 ? (
        <p className="stats-muted">{S.history.recordsPage.none}</p>
      ) : (
        <ul className="bests" aria-label={S.history.recordsPage.listLabel}>
          {data.bests.map((b) => (
            <li key={b.exerciseId}>
              <Link to={`/cwiczenia/${b.exerciseId}`} className="bests__row">
                <span className="bests__body">
                  <strong>{b.name}</strong>
                  <span>
                    {S.history.recordsPage.heaviest} {formatKg(b.records.heaviest.weight)} kg × {b.records.heaviest.reps}
                    <small> · {formatDay(b.records.heaviest.at)}</small>
                  </span>
                  <span>
                    {S.history.recordsPage.oneRm} {formatKg(b.records.e1rm.value)} kg
                    <small> · {formatDay(b.records.e1rm.at)}</small>
                  </span>
                  {b.records.longestTime && (
                    <span>
                      {S.history.recordsPage.longest} {formatDuration(b.records.longestTime.sec)}
                      <small> · {formatDay(b.records.longestTime.at)}</small>
                    </span>
                  )}
                  {b.records.longestDistance && (
                    <span>
                      {S.history.recordsPage.farthest} {formatDistance(b.records.longestDistance.m, 'timeDistance')}
                      <small> · {formatDay(b.records.longestDistance.at)}</small>
                    </span>
                  )}
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
