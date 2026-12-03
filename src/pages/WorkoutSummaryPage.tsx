import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useParams } from 'react-router';
import { Award, Trophy } from 'lucide-react';
import { computeBadges } from '../data/badges';
import { clampGoal } from '../data/motivation';
import { getSettings } from '../data/settings';
import { loadStatsInput } from '../data/stats';
import { db } from '../data/db';
import { isFinished, summarizeWorkout, type RecordKind } from '../data/workouts';
import { applyPlanChanges, diffWorkoutVsPlan, saveWorkoutAsDay, type PlanChange } from '../data/planSync';
import type { Workout } from '../data/types';
import '../components/Sheet.css';
import { formatClock, formatKg } from '../data/progression';
import { formatDay } from './planFormat';
import { setsLabel } from '../data/plural';
import { S } from '../i18n';
import './PlansPage.css';
import './WorkoutSummaryPage.css';

const RECORD_LABEL: Record<RecordKind, string> = {
  weight: S.workout.summary.recordWeight,
  e1rm: S.workout.summary.recordE1rm,
  volume: S.workout.summary.recordVolume,
  reps: S.workout.summary.recordReps,
};

function recordValue(r: { kind: RecordKind; value: number; weight?: number; reps?: number }): string {
  if (r.kind === 'reps') return `${formatKg(r.weight ?? 0)} kg × ${r.reps ?? r.value}`;
  return `${formatKg(r.value)} kg`;
}

function describeChange(c: PlanChange, name: (id: string) => string): string {
  switch (c.kind) {
    case 'swap': return S.workout.summary.changeSwap(name(c.fromExerciseId), name(c.toExerciseId));
    case 'add': return S.workout.summary.changeAdd(name(c.exerciseId), setsLabel(c.item.sets));
    case 'remove': return S.workout.summary.changeRemove(name(c.exerciseId));
    case 'sets': return S.workout.summary.changeSets(name(c.exerciseId), c.from, c.to);
    case 'warmups': return S.workout.summary.changeWarmups(name(c.exerciseId), c.from, c.to);
    case 'order': return S.workout.summary.changeOrder(c.order.map(name).join(' → '));
  }
}

function PlanChangesSection({ workout }: { workout: Workout }) {
  const [state, setState] = useState<{ changes: PlanChange[]; names: Map<string, string> } | null>(null);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [status, setStatus] = useState<'open' | 'saved' | 'hidden'>('open');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const changes = await diffWorkoutVsPlan(workout.id);
      const ids = [...new Set(changes.flatMap((c) => (c.kind === 'swap' ? [c.fromExerciseId, c.toExerciseId] : c.kind === 'order' ? c.order : [c.exerciseId])))];
      const found = await db.exercises.bulkGet(ids);
      const names = new Map(ids.map((x, i) => [x, found[i]?.name ?? S.workout.unknownExercise]));
      if (cancelled) return;
      setState({ changes, names });
      setChecked(new Set(changes.map((_, i) => i)));
    })();
    return () => { cancelled = true; };
  }, [workout.id]);

  if (status === 'saved') return <p className="summary__saved" role="status">{S.workout.summary.planUpdated}</p>;
  if (status === 'hidden' || !state || state.changes.length === 0) return null;
  const { changes, names } = state;
  const name = (x: string) => names.get(x) ?? S.workout.unknownExercise;

  const save = async () => {
    try {
      setError(null);
      await applyPlanChanges(workout.planId!, workout.dayId!, changes.filter((_, i) => checked.has(i)));
      setStatus('saved');
    } catch (e) {
      setError(e instanceof Error ? e.message : S.workout.summary.saveFailed);
    }
  };

  return (
    <section className="summary__sync" aria-label={S.workout.summary.changesTitle}>
      <h2>{S.workout.summary.changesTitle}</h2>
      <ul>
        {changes.map((c, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={checked.has(i)}
                onChange={() => {
                  const next = new Set(checked);
                  if (next.has(i)) next.delete(i); else next.add(i);
                  setChecked(next);
                }}
              />
              <span>{describeChange(c, name)}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p className="name-sheet__error" role="alert">{error}</p>}
      <button
        type="button"
        className="plan-btn plan-btn--primary plan-btn--block"
        disabled={checked.size === 0}
        onClick={() => void save()}
      >
        {S.workout.summary.saveInPlan}
      </button>
      <button type="button" className="summary__skip" onClick={() => setStatus('hidden')}>
        {S.workout.summary.keepPlan}
      </button>
    </section>
  );
}

function SaveAsDaySection({ workout }: { workout: Workout }) {
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<{ planId: string; planName: string } | null>(null);
  const [dayName, setDayName] = useState(workout.name);
  const [choice, setChoice] = useState<string>('');
  const [newName, setNewName] = useState<string>(S.workout.summary.defaultPlanName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (saved) {
    return (
      <p className="summary__saved" role="status">
        {S.workout.summary.savedInPlan(saved.planName)}{' '}
        <Link to={`/plany/${saved.planId}`}>{S.workout.summary.viewPlan}</Link>
      </p>
    );
  }
  if (!plans) return null;
  const selected = choice === '' ? (plans[0]?.id ?? 'new') : choice;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const target = selected === 'new' ? { newPlanName: newName } : { planId: selected };
      const res = await saveWorkoutAsDay(workout.id, target, dayName);
      const plan = await db.plans.get(res.planId);
      setSaved({ planId: res.planId, planName: plan?.name ?? '' });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : S.workout.summary.saveFailed);
      setBusy(false);
    }
  };

  return (
    <>
      <section className="summary__sync" aria-label={S.workout.summary.saveDayTitle}>
        <h2>{S.workout.summary.saveDayTitle}</h2>
        <p className="muted">{S.workout.summary.saveDayHint}</p>
        <button type="button" className="plan-btn plan-btn--block" onClick={() => setOpen(true)}>
          {S.workout.summary.saveDayTitle}
        </button>
      </section>
      {open && (
        <div
          className="sheet-backdrop sheet-backdrop--top"
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
        >
          <div role="dialog" aria-label={S.workout.summary.saveDayTitle} aria-modal="true" className="sheet">
            <form
              className="confirm-sheet__body"
              onSubmit={(e) => { e.preventDefault(); void save(); }}
            >
              <p className="confirm-sheet__title">{S.workout.summary.saveDayTitle}</p>
              <label className="name-sheet__label">
                {S.workout.summary.dayName}
                <input
                  type="text"
                  className="name-sheet__input"
                  autoFocus
                  value={dayName}
                  onChange={(e) => setDayName(e.target.value)}
                />
              </label>
              <fieldset className="summary__plans">
                <legend>{S.workout.summary.plan}</legend>
                {plans.map((p) => (
                  <label key={p.id} className="summary__radio">
                    <input type="radio" name="target-plan" checked={selected === p.id} onChange={() => setChoice(p.id)} />
                    <span>{p.name}</span>
                  </label>
                ))}
                <label className="summary__radio">
                  <input type="radio" name="target-plan" checked={selected === 'new'} onChange={() => setChoice('new')} />
                  <span>{S.workout.summary.newPlan}</span>
                </label>
              </fieldset>
              {selected === 'new' && (
                <label className="name-sheet__label">
                  {S.workout.summary.newPlanName}
                  <input
                    type="text"
                    className="name-sheet__input"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </label>
              )}
              {error && <p className="name-sheet__error" role="alert">{error}</p>}
              <div className="confirm-sheet__actions">
                <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary" disabled={busy}>
                  {S.workout.setEdit.save}
                </button>
                <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={() => setOpen(false)}>
                  {S.workout.setEdit.cancel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export default function WorkoutSummaryPage() {
  const { id = '' } = useParams();
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id);
    if (!workout) return { workout: undefined };
    const summary = await summarizeWorkout(id);
    const names = await db.exercises.bulkGet(summary.records.map((r) => r.exerciseId));
    const hasDone = (await db.sets.where('workoutId').equals(id).toArray()).some((s) => s.completedAt !== undefined);
    // Badges earned by this very workout (computed from finished history, so only once it is finished).
    const badges = isFinished(workout)
      ? computeBadges(await loadStatsInput(), clampGoal((await getSettings()).weeklyGoal), Date.now()).filter(
          (b) => b.workoutId === id,
        )
      : [];
    return { workout, summary, hasDone, badges, names: names.map((e) => e?.name ?? S.workout.unknownExercise) };
  }, [id]);
  // Remembered from the first load: saving as a plan day links the workout, which must not swap the sections.
  const startedWithoutPlan = useRef<boolean | null>(null);
  if (startedWithoutPlan.current === null && data?.workout) {
    startedWithoutPlan.current = !data.workout.planId || !data.workout.dayId;
  }

  if (!data) return <article className="summary" />;
  if (!data.workout) {
    return (
      <article className="summary">
        <p>{S.workout.summary.notFound}</p>
        <Link to="/" className="plan-btn plan-btn--primary">{S.workout.summary.done}</Link>
      </article>
    );
  }
  const { workout, summary, names, hasDone, badges } = data as Exclude<typeof data, { workout: undefined }>;
  const finished = workout.endedAt !== undefined;

  return (
    <article className="summary">
      <p className="summary__kicker">{S.workout.summary.kicker}</p>
      <h1>{workout.name}</h1>
      <p className="muted summary__date">{formatDay(workout.startedAt)}</p>

      <div className="summary__tiles">
        <div className="summary__tile">
          <span>{S.workout.summary.time}</span>
          <strong>{formatClock(summary.durationSec)}</strong>
        </div>
        <div className="summary__tile">
          <span>{S.workout.summary.sets}</span>
          <strong>{summary.sets}</strong>
          <small>{S.workout.summary.workingSetsWord(summary.sets)}</small>
        </div>
        <div className="summary__tile summary__tile--wide">
          <span>{S.workout.summary.volume}</span>
          <strong>{formatKg(summary.volume)} kg</strong>
          <small>{S.workout.summary.noWarmups}</small>
        </div>
      </div>

      {badges.length > 0 && (
        <section className="summary__badges" aria-label={S.workout.summary.newBadge}>
          <h2>{badges.length === 1 ? S.workout.summary.newBadgeTitle : S.workout.summary.newBadgesTitle}</h2>
          <ul>
            {badges.map((b, i) => (
              <li key={b.id} style={{ animationDelay: `${120 + i * 80}ms` }}>
                <span className="summary__badge-icon" aria-hidden="true">
                  <Award size={24} />
                </span>
                <span>
                  <strong>{b.title}</strong>
                  <span className="muted"> — {b.description}</span>
                </span>
              </li>
            ))}
          </ul>
          <Link to="/statystyki/rekordy" className="summary__badges-link">{S.workout.summary.allBadges}</Link>
        </section>
      )}

      <section className="summary__records" aria-label={S.workout.summary.newRecords}>
        <h2>{S.workout.summary.newRecords}</h2>
        {summary.records.length === 0 ? (
          <p className="muted">{S.workout.summary.noRecords}</p>
        ) : (
          <ul>
            {summary.records.map((r, i) => (
              <li key={`${r.exerciseId}-${r.kind}`}>
                <Trophy size={20} aria-hidden="true" />
                <span>
                  <strong>{names[i]}</strong>
                  <span className="muted"> — {RECORD_LABEL[r.kind]} {recordValue(r)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {finished && !startedWithoutPlan.current && <PlanChangesSection workout={workout} />}
      {finished && startedWithoutPlan.current && hasDone && <SaveAsDaySection workout={workout} />}

      <Link to="/" replace className="plan-btn plan-btn--primary plan-btn--block summary__done">{S.workout.summary.done}</Link>
    </article>
  );
}
