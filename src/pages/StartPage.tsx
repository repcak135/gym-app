import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { useState } from 'react';
import { Settings, ScanLine, UserPlus } from 'lucide-react';
import { S } from '../i18n';
import { db } from '../data/db';
import { formatTarget, getLastPlanDayId, nextDay } from '../data/plans';
import { measureOf } from '../data/measure';
import { getActiveWorkout, startWorkout } from '../data/workouts';
import { useNow } from '../hooks/useNow';
import { unlockAudio } from '../audio/beep';
import { formatClock } from '../data/progression';
import { exercisesLabel } from '../data/plural';
import { InstallCard } from '../components/InstallGuide';
import type { Workout } from '../data/types';
import ScanQrSheet from '../components/ScanQrSheet';
import BackupReminder from '../components/BackupReminder';
import WeekGoalCard from '../components/WeekGoalCard';
import QuickWeight from '../components/QuickWeight';
import MonthCard from '../month/MonthCard';
import { CloudHoldBanner } from './CloudPage';
import './StartPage.css';
import './SettingsPage.css';

function StartHeader() {
  return (
    <div className="start-header">
      <h1>{S.history.start.title}</h1>
      <QuickWeight />
      <Link to="/ustawienia" className="start-settings" aria-label={S.history.start.settings}>
        <Settings size={22} aria-hidden="true" />
      </Link>
    </div>
  );
}

const MAX_SHOWN = 6;

function ActiveWorkoutCard({ workout }: { workout: Workout }) {
  const now = useNow(1000);
  return (
    <section className="start-card start-card--live" aria-label={S.history.start.liveLabel}>
      <p className="start-label">{S.history.start.liveTimer(formatClock((now - workout.startedAt) / 1000))}</p>
      <p className="start-day">{workout.name}</p>
      <Link to="/trening" className="start-btn" onClick={() => unlockAudio()}>{S.history.start.back}</Link>
    </section>
  );
}

function EmptyWorkoutButton() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className="start-btn start-btn--ghost"
      onClick={() => { unlockAudio(); void startWorkout({}).then(() => navigate('/trening')); }}
    >
      {S.history.start.empty}
    </button>
  );
}

function ScanButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="start-scan" onClick={() => setOpen(true)}>
        <ScanLine size={16} aria-hidden="true" /> {S.history.start.scan}
      </button>
      {open && <ScanQrSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function RecommendLink() {
  return (
    <Link to="/ustawienia/polec" className="start-scan">
      <UserPlus size={16} aria-hidden="true" /> {S.settings.recommend.row}
    </Link>
  );
}

export default function StartPage() {
  const navigate = useNavigate();
  const data = useLiveQuery(async () => {
    const active = await getActiveWorkout();
    if (active) return { plan: undefined, active };
    const settings = await db.settings.get('app');
    const plan = settings?.activePlanId ? await db.plans.get(settings.activePlanId) : undefined;
    if (!plan) return { plan: undefined };
    const lastDayId = await getLastPlanDayId(plan.id);
    const day = nextDay(plan, lastDayId);
    const items = day?.items ?? [];
    const exercises = await db.exercises.bulkGet(items.map((i) => i.exerciseId));
    return {
      plan,
      day,
      items,
      names: exercises.map((e) => e?.name ?? S.history.start.unknownExercise),
      measures: exercises.map((e) => measureOf(e)),
    };
  });

  if (!data) return <article><StartHeader /></article>;

  if ('active' in data && data.active) {
    return (
      <article>
        <StartHeader />
        <ActiveWorkoutCard workout={data.active} />
      </article>
    );
  }

  const { plan } = data;
  if (!plan) {
    return (
      <article>
        <StartHeader />
        <InstallCard />
        <CloudHoldBanner />
        <BackupReminder />
        <MonthCard />
        <section className="start-card">
          <p style={{ margin: 0 }}>{S.history.start.noPlan}</p>
          <Link to="/plany" className="start-btn inline">{S.history.start.createPlan}</Link>
        </section>
        <EmptyWorkoutButton />
        <WeekGoalCard />
        <ScanButton />
      <RecommendLink />
      </article>
    );
  }

  const { day, items = [], names = [], measures = [] } = data;

  return (
    <article>
      <StartHeader />
      <InstallCard />
      <CloudHoldBanner />
        <BackupReminder />
      <MonthCard />
      <section className="start-card" aria-label={S.history.start.nextWorkout}>
        <p className="start-label">{S.history.start.activePlan}</p>
        <Link to={`/plany/${plan.id}`} className="start-plan-link">{plan.name}</Link>
        {day ? (
          <>
            <p className="start-label">{S.history.start.nextDay}</p>
            <p className="start-day">{day.name}</p>
            <p className="start-count">{exercisesLabel(items.length)}</p>
            <button
              type="button"
              className="start-btn"
              disabled={items.length === 0}
              onClick={() => {
                unlockAudio();
                void startWorkout({ planId: plan.id, dayId: day.id }).then(() => navigate('/trening'));
              }}
            >
              {S.history.start.begin}
            </button>
            {items.length === 0 && <p className="start-hint">{S.history.start.dayEmpty}</p>}
            {items.length > 0 && (
              <ul className="start-list">
                {items.slice(0, MAX_SHOWN).map((it, i) => (
                  <li key={i}>
                    <span>{names[i]}</span>
                    <span className="muted">{formatTarget(it, measures[i])}</span>
                  </li>
                ))}
                {items.length > MAX_SHOWN && (
                  <li><span className="muted">{S.history.start.more(items.length - MAX_SHOWN)}</span></li>
                )}
              </ul>
            )}
          </>
        ) : (
          <>
            <p className="start-count">{S.history.start.noDays}</p>
            <Link to={`/plany/${plan.id}`} className="start-btn inline">{S.history.start.addDay}</Link>
          </>
        )}
      </section>
      <EmptyWorkoutButton />
      <WeekGoalCard />
      <ScanButton />
      <RecommendLink />
    </article>
  );
}
