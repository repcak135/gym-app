import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { S } from '../i18n';
import { useToday } from '../hooks/useNow';
import { listFinishedWorkouts, workoutDays, type WorkoutListItem } from '../data/history';
import { formatClock } from '../data/progression';
import { exercisesLabel, formatDay } from './planFormat';
import { MONTHS, MONTHS_GENITIVE, WEEKDAYS_SHORT, setsLabel } from './historyFormat';
import { removeWorkoutUndoable } from '../data/undoable';
import { showUndo } from '../undo';
import SwipeRow from '../components/SwipeRow';
import { historyView } from './historyView';
import './HistoryPage.css';

const WEEK_HEADER = S.history.historyPage.weekHeader;

// Coming back from a workout's details returns to the month and day you were looking at.

export default function HistoryPage() {
  const now = new Date(useToday());
  const [view, setView] = useState(() =>
    historyView.last ? { year: historyView.last.year, month: historyView.last.month } : { year: now.getFullYear(), month: now.getMonth() },
  );
  const [selectedDay, setSelectedDay] = useState<number | null>(() => historyView.last?.day ?? null);
  useEffect(() => {
    historyView.last = { ...view, day: selectedDay };
  }, [view, selectedDay]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  // Only the shown month is read. The title follows the tap at once; days and list come with the data (0.9.48).
  const { year, month } = view;
  const loaded = useLiveQuery(async () => {
    const start = +new Date(year, month, 1);
    const end = +new Date(year, month + 1, 1);
    return { year, month, items: await listFinishedWorkouts({ start, end }) };
  }, [year, month]);
  const items = loaded?.year === year && loaded.month === month ? loaded.items : undefined;

  function shiftMonth(delta: number) {
    const d = new Date(view.year, view.month + delta, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
    setSelectedDay(null);
  }

  const days = items ? workoutDays(items, year, month) : new Set<number>();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday first
  const isThisMonth = year === now.getFullYear() && month === now.getMonth();

  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const shown: WorkoutListItem[] = (items ?? []).filter(({ workout }) => {
    const d = new Date(workout.startedAt);
    if (d.getFullYear() !== year || d.getMonth() !== month) return false;
    return selectedDay === null || d.getDate() === selectedDay;
  });

  return (
    <article>
      <h1>{S.history.historyPage.title}</h1>

      <section
        className="cal"
        aria-label={S.history.historyPage.calendar}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStart.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const s = touchStart.current;
          touchStart.current = null;
          if (!s) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - s.x;
          const dy = t.clientY - s.y;
          if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) shiftMonth(dx < 0 ? 1 : -1);
        }}
      >
        <div className="cal__head">
          <button type="button" className="icon-btn" aria-label={S.history.historyPage.prevMonth} onClick={() => shiftMonth(-1)}>
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <h2 className="cal__title">{MONTHS[month]} {year}</h2>
          <button type="button" className="icon-btn" aria-label={S.history.historyPage.nextMonth} onClick={() => shiftMonth(1)}>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
        <div className="cal__grid cal__weekdays" aria-hidden="true">
          {WEEK_HEADER.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div className="cal__grid">
          {cells.map((day, i) => {
            if (day === null) return <span key={`e${i}`} className="cal__cell" />;
            const today = isThisMonth && day === now.getDate();
            const cls = `cal__cell${today ? ' cal__cell--today' : ''}`;
            if (!days.has(day)) return <span key={day} className={cls}>{day}</span>;
            return (
              <button
                key={day}
                type="button"
                className={`${cls} cal__cell--has${selectedDay === day ? ' cal__cell--selected' : ''}`}
                aria-label={S.history.historyPage.dayWithWorkout(day, MONTHS_GENITIVE[month])}
                aria-pressed={selectedDay === day}
                onClick={() => setSelectedDay(selectedDay === day ? null : day)}
              >
                {day}
                <span className="cal__dot" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </section>

      {selectedDay !== null && (
        <button type="button" className="history-chip" onClick={() => setSelectedDay(null)}>
          {S.history.historyPage.wholeMonth}
        </button>
      )}

      {items && shown.length === 0 && <p className="history-empty">{S.history.historyPage.empty}</p>}

      {shown.length > 0 && (
        <ul className="history-list list-in" aria-label={S.history.historyPage.listLabel}>
          {shown.map(({ workout, sets, exercises, durationSec }, i) => (
            <li key={workout.id} style={{ '--i': i } as React.CSSProperties}>
              <SwipeRow
                label={`${workout.name}, ${formatDay(workout.startedAt)}`}
                onDelete={async () => {
                  const restore = await removeWorkoutUndoable(workout.id);
                  showUndo(S.history.historyPage.deleted(workout.name), restore);
                }}
              >
              <Link to={`/historia/${workout.id}`} className="history-item">
                <span className="history-item__date">
                  {WEEKDAYS_SHORT[new Date(workout.startedAt).getDay()]}, {formatDay(workout.startedAt)}
                  {workout.source === 'import' && <span className="history-badge">{S.history.historyPage.import}</span>}
                </span>
                <span className="history-item__name">{workout.name}</span>
                <span className="history-item__meta">
                  {setsLabel(sets)} · {exercisesLabel(exercises)}
                  {durationSec !== undefined && ` · ${formatClock(durationSec)}`}
                </span>
              </Link>
              </SwipeRow>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
