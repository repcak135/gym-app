import { useToday } from '../hooks/useNow';
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, Trophy, Users } from 'lucide-react';
import { Link, useNavigate } from 'react-router';

import { S } from '../i18n';
import {
  computeStats,
  daysSinceTrained,
  loadStatsInput,
  periodRange,
  weeklyCounts,
  type Period,
  type ShoulderHeadKey,
  type StatsInput,
} from '../data/stats';
import { isFinished } from '../data/workouts';
import { MUSCLE_GROUPS } from '../data/muscleMap';
import { DELT_LABEL } from '../data/deltHeads';
import DonutChart from '../components/stats/DonutChart';
import WeekBars from '../components/stats/WeekBars';
import BodyMap from '../components/stats/BodyMap';
import Segmented from '../components/stats/Segmented';
import BodyStats from './BodyStats';
import MuscleWeek from './MuscleWeek';
import YearCalendar from '../components/stats/YearCalendar';
import { dayKey, yearActivity, type DayActivity } from '../data/motivation';
import { openHistoryDay } from './historyView';
import { setsLabel } from './historyFormat';
import './StatsPage.css';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'week', label: S.history.statsPage.periodWeek },
  { key: 'month', label: S.history.statsPage.periodMonth },
  { key: 'year', label: S.history.statsPage.periodYear },
  { key: 'all', label: S.history.statsPage.periodAll },
];

// Coming back to the tab keeps the period you were looking at.
let lastView: { period: Period; offset: number } = { period: 'month', offset: 0 };
let lastTab: 'training' | 'week' | 'body' = 'training';
let lastYear: number | null = null;

function formatDuration(sec: number): string {
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="stat-tile" role="group" aria-label={label}>
      <span className="stat-tile__label">{label}</span>
      <span className="stat-tile__value">{value}</span>
      {sub && <span className="stat-tile__sub">{sub}</span>}
    </div>
  );
}

const SHOULDER_HEAD_ROWS: [ShoulderHeadKey, string][] = [
  ['front', DELT_LABEL.front],
  ['side', DELT_LABEL.side],
  ['rear', DELT_LABEL.rear],
  ['unknown', S.history.statsPage.unspecified],
];

export default function StatsPage() {
  const [tab, setTab] = useState(lastTab);
  useEffect(() => {
    lastTab = tab;
  }, [tab]);
  return (
    <article className="stats">
      <div className="stats-head">
        <h1>{S.history.statsPage.title}</h1>
        <Link to="/statystyki/raport" className="stats-report-link">
          <FileSpreadsheet size={18} aria-hidden="true" />
          {S.history.statsPage.report}
        </Link>
      </div>
      <Link to="/statystyki/rekordy" className="stats-records-link">
        <Trophy size={18} aria-hidden="true" />
        <span>{S.history.statsPage.recordsLink}</span>
        <ChevronRight size={18} aria-hidden="true" className="stats-records-link__chev" />
      </Link>
      <Link to="/statystyki/ranking" className="stats-records-link">
        <Users size={18} aria-hidden="true" />
        <span>{S.history.statsPage.rankingLink}</span>
        <ChevronRight size={18} aria-hidden="true" className="stats-records-link__chev" />
      </Link>
      <Link to="/statystyki/miesiace" className="stats-records-link">
        <CalendarDays size={18} aria-hidden="true" />
        <span>{S.history.month.archive}</span>
        <ChevronRight size={18} aria-hidden="true" className="stats-records-link__chev" />
      </Link>
      <Segmented
        label={S.history.statsPage.title}
        options={[
          { key: 'training', label: S.history.statsPage.tabTraining },
          { key: 'week', label: S.history.statsPage.tabMuscles },
          { key: 'body', label: S.history.statsPage.tabBody },
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="stats-tab">
        {tab === 'training' ? <TrainingStats /> : tab === 'week' ? <MuscleWeek /> : <BodyStats />}
      </div>
    </article>
  );
}

function TrainingStats() {
  const input = useLiveQuery(() => loadStatsInput(), []);
  const now = useToday();
  const [view, setView] = useState(lastView);
  const [shouldersOpen, setShouldersOpen] = useState(false);
  const [muscleMode, setMuscleMode] = useState<'total' | 'primary' | 'secondary'>('total');
  const [bodyMode, setBodyMode] = useState<'sets' | 'days'>('sets');
  const [selGroup, setSelGroup] = useState<string | null>(null);
  useEffect(() => {
    lastView = view;
  }, [view]);

  const firstAt = useMemo(() => {
    if (!input) return undefined;
    let min: number | undefined;
    for (const w of input.workouts) if (isFinished(w) && (min === undefined || w.startedAt < min)) min = w.startedAt;
    return min;
  }, [input]);

  const range = periodRange(view.period, view.offset, now, firstAt);
  const stats = useMemo(() => (input ? computeStats(input, range) : null), [input, range.start, range.end]); // eslint-disable-line react-hooks/exhaustive-deps
  const weeks = useMemo(
    () => (input ? weeklyCounts(input, range, view.period) : []),
    [input, range.start, range.end, view.period], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const days = useMemo(() => (input ? daysSinceTrained(input, now) : {}), [input, now]);

  // Earliest period worth stepping back to: the one holding the first workout.
  const canGoBack = view.period !== 'all' && firstAt !== undefined && range.start > firstAt;

  function setPeriod(period: Period) {
    setView({ period, offset: 0 });
    setSelGroup(null);
  }
  function step(delta: number) {
    setView((v) => ({ ...v, offset: Math.min(0, v.offset + delta) }));
    setSelGroup(null);
  }

  const byGroup = stats ? stats.byGroup[muscleMode] : null;
  const slices = MUSCLE_GROUPS.map((g) => ({ ...g, value: byGroup?.[g.key] ?? 0 }));
  const groupTotal = slices.reduce((a, s) => a + s.value, 0);
  const selSlice = slices.find((s) => s.key === selGroup);

  return (
    <>
      <Segmented label={S.history.statsPage.period} options={PERIODS} value={view.period} onChange={setPeriod} />

      <div className="stats-period">
        {view.period !== 'all' ? (
          <button
            type="button"
            className="icon-btn"
            aria-label={S.history.statsPage.prevPeriod}
            disabled={!canGoBack}
            onClick={() => step(-1)}
          >
            <ChevronLeft size={22} />
          </button>
        ) : (
          <span className="stats-period__spacer" />
        )}
        <h2 className="stats-period__label">{range.label}</h2>
        {view.period !== 'all' ? (
          <button
            type="button"
            className="icon-btn"
            aria-label={S.history.statsPage.nextPeriod}
            disabled={view.offset >= 0}
            onClick={() => step(1)}
          >
            <ChevronRight size={22} />
          </button>
        ) : (
          <span className="stats-period__spacer" />
        )}
      </div>

      {!stats ? (
        <p className="stats-muted">{S.history.statsPage.loading}</p>
      ) : (
        <>
          <div className="stat-tiles">
            <Tile label={S.history.statsPage.workouts} value={String(stats.workouts)} />
            <Tile
              label={S.history.statsPage.totalTime}
              value={stats.timedWorkouts > 0 ? formatDuration(stats.totalSec) : '—'}
            />
            <Tile label={S.history.statsPage.avgTime} value={stats.avgSec !== undefined ? formatDuration(stats.avgSec) : '—'} />
            <Tile label={S.history.statsPage.workingSets} value={String(stats.workingSets)} sub={S.history.statsPage.withoutWarmups} />
          </div>

          {stats.workouts === 0 ? (
            <p className="stats-muted stats-empty">{S.history.statsPage.noWorkouts}</p>
          ) : (
            <>
              <section className="stats-card" aria-labelledby="st-muscles">
                <div className="stats-card__head">
                  <h2 id="st-muscles">{S.history.statsPage.setsPerMuscle}</h2>
                </div>
                <Segmented
                  label={S.history.statsPage.muscleKind}
                  options={[
                    { key: 'total', label: S.history.statsPage.modeTotal },
                    { key: 'primary', label: S.history.statsPage.modePrimary },
                    { key: 'secondary', label: S.history.statsPage.modeSecondary },
                  ]}
                  value={muscleMode}
                  onChange={(m) => {
                    setMuscleMode(m);
                    setSelGroup(null);
                  }}
                />
                {groupTotal === 0 ? (
                  <p className="stats-muted">{S.history.statsPage.noMappedSets(muscleMode === 'secondary')}</p>
                ) : (
                  <div className="muscles">
                    <DonutChart
                      slices={slices}
                      centerValue={String(selSlice ? selSlice.value : groupTotal)}
                      centerLabel={selSlice ? selSlice.label : S.history.statsPage.setsCenter}
                      selected={selGroup}
                      onSelect={setSelGroup}
                    />
                    <ul className="legend" aria-label={S.history.statsPage.setsPerMuscle}>
                      {slices
                        .filter((s) => s.value > 0)
                        .map((s) => (
                          <li key={s.key}>
                            <button
                              type="button"
                              className={selGroup === s.key ? 'legend__row legend__row--sel' : 'legend__row'}
                              onClick={() => setSelGroup(selGroup === s.key ? null : s.key)}
                            >
                              <span className="legend__dot" style={{ background: s.color }} />
                              <span className="legend__name">{s.label}</span>
                              <span className="legend__val">{s.value}</span>
                            </button>
                            {s.key === 'barki' && (
                              <button
                                type="button"
                                className="legend__expand"
                                aria-expanded={shouldersOpen}
                                aria-controls="st-shoulder-heads"
                                aria-label={S.history.statsPage.shouldersLabel}
                                onClick={() => setShouldersOpen((o) => !o)}
                              >
                                <ChevronDown size={18} aria-hidden="true" className={shouldersOpen ? 'legend__chev legend__chev--open' : 'legend__chev'} />
                              </button>
                            )}
                            {s.key === 'barki' && shouldersOpen && (
                              <ul id="st-shoulder-heads" className="legend legend--sub" aria-label={S.history.statsPage.shouldersByPart}>
                                {SHOULDER_HEAD_ROWS.map(([k, label]) => (
                                  <li key={k} className="legend__row legend__row--sub">
                                    <span className="legend__name">{label}</span>
                                    <span className="legend__val">{stats.shoulderHeads[muscleMode][k]}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
                {stats.unmappedSets > 0 && (
                  <p className="stats-note">
                    {S.history.statsPage.unmapped(setsLabel(stats.unmappedSets))}
                  </p>
                )}
                <p className="stats-note">
                  {muscleMode === 'total'
                    ? S.history.statsPage.noteTotal
                    : muscleMode === 'primary'
                      ? S.history.statsPage.notePrimary
                      : S.history.statsPage.noteSecondary}
                </p>
              </section>

              <section className="stats-card" aria-labelledby="st-body">
                <div className="stats-card__head">
                  <h2 id="st-body">{S.history.statsPage.silhouette}</h2>
                </div>
                <Segmented
                  label={S.history.statsPage.silhouetteMode}
                  options={[
                    { key: 'sets', label: S.history.statsPage.modeSets },
                    { key: 'days', label: S.history.statsPage.modeDays },
                  ]}
                  value={bodyMode}
                  onChange={setBodyMode}
                />
                <BodyMap values={bodyMode === 'sets' ? stats.byBody : days} mode={bodyMode} />
                <p className="stats-note">
                  {bodyMode === 'sets'
                    ? S.history.statsPage.noteSets
                    : S.history.statsPage.noteDays}
                </p>
              </section>
            </>
          )}

          {firstAt !== undefined && <ActivityCard input={input!} firstAt={firstAt} now={now} />}

          {weeks.length > 0 && (firstAt !== undefined) && (
            <section className="stats-card" aria-labelledby="st-weeks">
              <div className="stats-card__head">
                <h2 id="st-weeks">{S.history.statsPage.weeklyWorkouts}</h2>
              </div>
              <WeekBars weeks={weeks} />
            </section>
          )}
        </>
      )}
    </>
  );
}

function ActivityCard({ input, firstAt, now }: { input: StatsInput; firstAt: number; now: number }) {
  const navigate = useNavigate();
  const thisYear = new Date(now).getFullYear();
  const firstYear = new Date(firstAt).getFullYear();
  const [year, setYear] = useState(() => Math.min(thisYear, Math.max(firstYear, lastYear ?? thisYear)));
  useEffect(() => {
    lastYear = year;
  }, [year]);
  const days = useMemo(() => yearActivity(input, year), [input, year]);

  function open(key: string, a: DayActivity) {
    if (a.workoutIds.length === 1) {
      navigate(`/historia/${a.workoutIds[0]}`);
      return;
    }
    const [y, m, d] = key.split('-').map(Number);
    openHistoryDay(y, m - 1, d);
    navigate('/historia');
  }

  return (
    <section className="stats-card" aria-labelledby="st-activity">
      <div className="stats-card__head">
        <h2 id="st-activity">{S.history.statsPage.activity}</h2>
      </div>
      <YearCalendar
        year={year}
        days={days}
        todayKey={dayKey(now)}
        canPrev={year > firstYear}
        canNext={year < thisYear}
        onPrev={() => setYear((y) => y - 1)}
        onNext={() => setYear((y) => y + 1)}
        onOpenDay={open}
      />
      <p className="stats-note">{S.history.statsPage.activityNote}</p>
    </section>
  );
}
