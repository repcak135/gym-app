import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { S } from '../i18n';
import { db } from '../data/db';
import { archiveMonths } from '../data/monthSummary';
import { monthTitle } from './monthView';
import '../pages/StatsPage.css';
import './Month.css';

/** Statystyki › Podsumowania miesięcy: past months that have a workout, newest first. */
export default function MonthArchivePage() {
  const [now] = useState(() => Date.now());
  const months = useLiveQuery(async () => archiveMonths(await db.workouts.toArray(), now), [now]);
  const T = S.history.month;
  return (
    <article className="month-page">
      <Link to="/statystyki" className="month-page__back">
        <ChevronLeft size={18} aria-hidden="true" /> {T.back}
      </Link>
      <h1>{T.archive}</h1>
      <p className="stats-muted">{T.archiveHint}</p>
      {months && months.length === 0 && <p className="stats-muted">{S.history.statsPage.noWorkouts}</p>}
      <ul className="month-archive">
        {months?.map((m) => (
          <li key={m.month}>
            <Link to={`/statystyki/miesiac/${m.month}`}>
              {monthTitle(m.month)}
              <small>{S.common.workouts(m.workouts)}</small>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
