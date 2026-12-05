import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router';
import { ChevronRight, X } from 'lucide-react';
import { S } from '../i18n';
import { db } from '../data/db';
import { getSettings, updateSettings } from '../data/settings';
import { shouldShowMonthCard } from '../data/monthSummary';
import { compareText, fmtKg, loadMonthView, monthName } from './monthView';
import './Month.css';

/** Start, days 1–7: "Listopad w skrócie" for the previous month (if it had a workout), until ✕. */
export default function MonthCard() {
  const [now] = useState(() => Date.now());
  const view = useLiveQuery(async () => {
    const [workouts, settings] = await Promise.all([db.workouts.toArray(), getSettings()]);
    const month = shouldShowMonthCard(workouts, now, settings.monthCardDismissed);
    return month ? loadMonthView(month) : null;
  }, [now]);
  if (!view) return null;
  const { summary: s, names } = view;
  return (
    <section className="month-card" aria-label={S.history.month.cardLabel}>
      <button
        type="button"
        className="month-card__close"
        aria-label={S.history.month.dismiss}
        onClick={() => void updateSettings({ monthCardDismissed: s.month })}
      >
        <X size={18} aria-hidden="true" />
      </button>
      <Link to={`/statystyki/miesiac/${s.month}`} className="month-card__link">
        <span className="month-card__kicker">🍌 {S.history.month.cardLabel}</span>
        <span className="month-card__title">{S.history.month.cardTitle(monthName(s.month))}</span>
        <span className="month-card__stats">
          <span>
            <b>{s.workouts}</b> {S.common.workouts(s.workouts).replace(/^\d+ /, '')}
          </span>
          <span>
            <b>{fmtKg(s.volumeKg)}</b>
          </span>
          <span>
            <b>{s.records.length}</b> {S.history.month.recordsCount(s.records.length)}
          </span>
        </span>
        <span className="month-card__sub">{compareText(s)}</span>
        {s.topExercise && (
          <span className="month-card__sub">
            {S.history.month.top}: {names.get(s.topExercise.exerciseId)}
          </span>
        )}
        <span className="month-card__open">
          {S.history.month.open} <ChevronRight size={16} aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
