import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useNavigate } from 'react-router';
import { ArrowLeftRight, Check, ChevronLeft, GripVertical, ListChecks, MoreHorizontal } from 'lucide-react';
import { db } from '../data/db';
import { getSettings } from '../data/settings';
import { presetHasSound, setBreakSilent, setSoundWanted } from '../audio/beep';
import { formatClock } from '../data/progression';
import { isStagnating } from '../data/setTargets';
import {
  addExercises,
  discardWorkout,
  finishWorkout,
  getActiveWorkout,
  getExerciseHistory,
  getLastSets,
  getWorkoutSets,
  linkExercises,
  moveExercise,
  removeExercise,
  removeSet,
  setCurrentIndex,
  swapExercise,
  setExerciseRest,
  unlinkExercise,
} from '../data/workouts';
import { groupAt, groupLabel, groupsOf, linkItems, nextInRound } from '../data/supersets';
import type { WorkoutSet } from '../data/types';
import { useNow } from '../hooks/useNow';
import { unlockAudio } from '../audio/beep';
import { useWakeLock } from '../hooks/useWakeLock';
import ExercisePanel from '../components/workout/ExercisePanel';
import RestBar, { RestEndBanner } from '../components/workout/RestBar';
import { isAndroid } from '../audio/backgroundRest';
import ExerciseInfoSheet, { type InfoTab } from '../components/workout/ExerciseInfoSheet';
import ExerciseThumb from '../components/ExerciseThumb';
import { isExerciseDone, nextAfterExerciseDone, setsWord, type ExerciseProgress } from '../data/workoutFlow';
import ExercisePicker from '../components/ExercisePicker';
import RestEditSheet from '../components/workout/RestEditSheet';
import ActionSheet from '../components/ActionSheet';
import { S, getLang } from '../i18n';
import './PlansPage.css';
import './WorkoutPage.css';

function Elapsed({ since }: { since: number }) {
  const now = useNow(1000);
  return <span className="workout-bar__time" aria-label={S.workout.page.elapsed}>{formatClock((now - since) / 1000)}</span>;
}

type Sheet =
  | { kind: 'menu' }
  | { kind: 'finish' }
  | { kind: 'empty' }
  | { kind: 'discard' }
  | { kind: 'remove-exercise' }
  | { kind: 'remove-set'; set: WorkoutSet }
  | { kind: 'swap-refused' }
  | { kind: 'add' }
  | { kind: 'swap'; index: number }
  | { kind: 'rest'; index: number }
  | { kind: 'info'; tab: InfoTab };

export default function WorkoutPage() {
  useWakeLock();
  const navigate = useNavigate();

  const data = useLiveQuery(async () => {
    const workout = await getActiveWorkout();
    if (!workout) return { workout: undefined };
    const items = workout.exercises ?? [];
    const [sets, exercises, notes, settings] = await Promise.all([
      getWorkoutSets(workout.id),
      db.exercises.bulkGet(items.map((i) => i.exerciseId)),
      db.notes.bulkGet(items.map((i) => i.exerciseId)),
      getSettings(),
    ]);
    setBreakSilent(!!settings.restSoundBreaksSilent);
    setSoundWanted(presetHasSound(settings.restSoundPreset));
    return { workout, items, sets, exercises, notes, settings };
  });

  const workout = data?.workout;
  const items = data && data.workout ? data.items : [];

  // Last session per exercise: history does not change during a workout, so load it once per exercise.
  const [lastSets, setLastSets] = useState<Record<string, WorkoutSet[]>>({});
  const idsKey = items.map((i) => i.exerciseId).join(',');
  useEffect(() => {
    if (!workout) return;
    let alive = true;
    const missing = items.map((i) => i.exerciseId).filter((id) => !(id in lastSets));
    if (missing.length === 0) return;
    void Promise.all(missing.map((id) => getLastSets(id, workout.id))).then((res) => {
      if (!alive) return;
      setLastSets((prev) => {
        const next = { ...prev };
        missing.forEach((id, i) => (next[id] = res[i]));
        return next;
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, workout?.id]);

  // The 4 newest finished sessions per exercise (working sets) for the stagnation hint; also loaded once.
  const [recent, setRecent] = useState<Record<string, { weight: number; reps: number }[][]>>({});
  useEffect(() => {
    if (!workout) return;
    let alive = true;
    const missing = items.map((i) => i.exerciseId).filter((id) => !(id in recent));
    if (missing.length === 0) return;
    void Promise.all(missing.map((id) => getExerciseHistory(id, workout.id))).then((res) => {
      if (!alive) return;
      setRecent((prev) => {
        const next = { ...prev };
        missing.forEach((id, i) => {
          next[id] = res[i].slice(0, 4).map((h) =>
            h.sets.filter((s) => !s.warmup).map((s) => ({ weight: s.weight, reps: s.reps })),
          );
        });
        return next;
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, workout?.id]);

  // ---- pager ----
  const pager = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const savedIndex = workout?.currentIndex ?? 0;
  // A bad stored index (NaN from an old bug) must never break the screen: fall back to 0.
  const wanted = index ?? savedIndex;
  const current = Math.max(0, Math.min(Number.isFinite(wanted) ? Math.round(wanted) : 0, items.length - 1));

  // On open, jump to the exercise the workout was left on.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !workout || !pager.current) return;
    restored.current = true;
    const el = pager.current;
    el.scrollTo({ left: savedIndex * el.clientWidth, behavior: 'instant' as ScrollBehavior });
    setIndex(savedIndex);
  }, [workout, savedIndex]);

  const scrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onScroll = useCallback(() => {
    const el = pager.current;
    if (!el || !workout) return;
    if (scrollTimer.current) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      // Hidden / not laid out (iPhone in the background): width 0 would give NaN.
      if (!el.clientWidth) return;
      const i = Math.round(el.scrollLeft / el.clientWidth);
      // Never rest between two exercises (CSS snap does not always re-snap).
      if (Math.abs(el.scrollLeft - i * el.clientWidth) > 2) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
      setIndex(i);
      if (i !== workout.currentIndex) void setCurrentIndex(workout.id, i);
    }, 120);
  }, [workout]);

  const goTo = (i: number) => {
    const el = pager.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  // A newly added exercise: show it.
  const prevCount = useRef<number | null>(null);
  useEffect(() => {
    if (!workout) return;
    if (prevCount.current !== null && items.length > prevCount.current) {
      const i = items.length - 1;
      requestAnimationFrame(() => goTo(i));
    }
    prevCount.current = items.length;
  }, [items.length, workout]);

  // Rest-end banner: null = hidden, else how long ago the rest ended (0 = just now).
  const [banner, setBanner] = useState<number | null>(null);
  const onRestEnd = useCallback((lateMs: number) => setBanner(lateMs), []);
  const hideBanner = useCallback(() => setBanner(null), []);

  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);

  const setsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of data?.workout ? data.sets : []) {
      const list = map.get(s.exerciseId) ?? [];
      list.push(s);
      map.set(s.exerciseId, list);
    }
    return map;
  }, [data]);

  // ---- list view + auto-advance ----
  const [view, setView] = useState<'list' | 'exercise'>('exercise');
  const progress = useMemo<ExerciseProgress[]>(
    () =>
      items.map((it) => {
        const list = setsByExercise.get(it.exerciseId) ?? [];
        return { completed: list.filter((s) => s.completedAt !== undefined).length, total: list.length };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, setsByExercise],
  );
  const mode = data?.workout ? data.settings.afterExerciseDone : 'next';
  const latest = useRef({ progress, current, mode, view });
  latest.current = { progress, current, mode, view };

  const advanceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(advanceTimer.current), []);
  const onExerciseDone = useCallback((doneIndex: number) => {
    clearTimeout(advanceTimer.current);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    advanceTimer.current = setTimeout(
      () => {
        const l = latest.current;
        // The user may have moved on or undone the set during the wait.
        if (l.view !== 'exercise' || l.current !== doneIndex || !isExerciseDone(l.progress[doneIndex] ?? { completed: 0, total: 0 })) return;
        // A sheet is open (e.g. "Jak ciężka była ta seria?"): stay — the owner is still on this exercise.
        if (document.querySelector('[role="dialog"]')) return;
        const action = nextAfterExerciseDone(l.progress, doneIndex, l.mode);
        if (action.kind === 'list') setView('list');
        else if (action.kind === 'exercise') goTo(action.index);
      },
      reduce ? 0 : 700,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A set was completed: inside a superset / circuit move to the partner (no rest), at the end of a
  // round go back to the first exercise that still has sets; a finished group (or a plain exercise)
  // uses the auto-advance setting.
  const onSetCompleted = useCallback(
    async (index: number, exerciseDone: boolean) => {
      if (!workout) return;
      const w = await db.workouts.get(workout.id);
      const list = w?.exercises ?? [];
      const g = groupAt(list, index);
      if (!g) {
        if (exerciseDone) onExerciseDone(index);
        return;
      }
      const sets = await getWorkoutSets(workout.id);
      const remaining = list.map(
        (e) => sets.filter((s) => s.exerciseId === e.exerciseId && s.completedAt === undefined).length,
      );
      const r = nextInRound(list, remaining, index);
      if (r.next !== null && !r.endOfRound) {
        goTo(r.next);
        return;
      }
      let first: number | null = null;
      for (let i = g.start; i <= g.end; i++) {
        if (remaining[i] > 0) {
          first = i;
          break;
        }
      }
      if (first !== null) {
        if (first !== index) goTo(first);
      } else if (exerciseDone) onExerciseDone(index);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workout?.id, onExerciseDone],
  );

  // Back from the list: the (hidden) pager shows the exercise that is current now.
  useEffect(() => {
    const el = pager.current;
    if (view !== 'exercise' || !el) return;
    el.scrollTo({ left: current * el.clientWidth, behavior: 'instant' as ScrollBehavior });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // ---- reorder (drag handle in the list, "Przesuń" in the menu) ----
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const dragInfo = useRef<{ startY: number; mids: number[]; from: number; to: number } | null>(null);

  const reorder = async (from: number, to: number) => {
    if (!workout || from === to) return;
    // Which position the exercise on screen ends up at.
    let next = current;
    if (current === from) next = to;
    else if (from < current && to >= current) next = current - 1;
    else if (from > current && to <= current) next = current + 1;
    await moveExercise(workout.id, from, to);
    setIndex(next);
    requestAnimationFrame(() => {
      const el = pager.current;
      if (el) el.scrollTo({ left: next * el.clientWidth, behavior: 'instant' as ScrollBehavior });
    });
  };

  const onHandleDown = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const mids = rowRefs.current.slice(0, items.length).map((li) => {
      const r = li?.getBoundingClientRect();
      return r ? r.top + r.height / 2 : 0;
    });
    dragInfo.current = { startY: e.clientY, mids, from: i, to: i };
    setDrag({ from: i, dy: 0 });
  };
  const onHandleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragInfo.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    const center = d.mids[d.from] + dy;
    d.to = d.mids.filter((m, k) => k !== d.from && m < center).length;
    setDrag({ from: d.from, dy });
  };
  const onHandleUp = (e: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const d = dragInfo.current;
    if (!d) return;
    dragInfo.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDrag(null);
    if (commit) void reorder(d.from, d.to);
  };

  const openFromList = (i: number) => {
    if (workout) void setCurrentIndex(workout.id, i);
    setIndex(i);
    setView('exercise');
  };

  if (!data) return <div className="workout" />;
  if (!workout) {
    return (
      <div className="workout workout--none">
        <p>{S.workout.page.noWorkout}</p>
        <Link to="/" className="plan-btn plan-btn--primary">{S.workout.page.backToStart}</Link>
      </div>
    );
  }

  const { exercises, notes, settings } = data as Exclude<typeof data, { workout: undefined }>;
  const currentItem = items[current];
  const currentName = exercises[current]?.name ?? S.workout.unknownExercise;
  const hasDone = (i: number) =>
    items[i] ? (setsByExercise.get(items[i].exerciseId) ?? []).some((s) => s.completedAt !== undefined) : false;
  const currentHasDone = hasDone(current);
  // Swap refuses exercises with completed sets, so those sets never move to another exercise.
  const askSwap = (i: number) => setSheet(hasDone(i) ? { kind: 'swap-refused' } : { kind: 'swap', index: i });

  const groups = groupsOf(items);
  const groupChipOf = (i: number): string | undefined => {
    const g = groups.find((x) => i >= x.start && i <= x.end);
    if (!g) return undefined;
    const size = g.end - g.start + 1;
    const nextIdx = i === g.end ? g.start : i + 1;
    return S.workout.page.groupChip(groupLabel(size), i - g.start + 1, size, exercises[nextIdx]?.name ?? S.workout.unknownExercise);
  };
  const canLink = linkItems(items, current) !== null;
  const currentGrouped = groupAt(items, current) !== null;

  const finish = async () => {
    const result = await finishWorkout(workout.id);
    if (result === 'empty') setSheet({ kind: 'empty' });
    else navigate(`/trening/podsumowanie/${workout.id}`, { replace: true });
  };

  const discard = async () => {
    await discardWorkout(workout.id);
    navigate('/', { replace: true });
  };

  return (
    // Any tap unlocks audio (needed after the app was reopened mid-workout).
    <div
      className="workout"
      onPointerDown={() => {
        unlockAudio();
        // Any tap after the last set (e.g. opening RIR) cancels the jump to the next exercise.
        clearTimeout(advanceTimer.current);
      }}
    >
      <header className="workout-bar">
        <Link to="/" className="workout-bar__icon" aria-label={S.workout.page.backAria}>
          <ChevronLeft size={26} aria-hidden="true" />
        </Link>
        <div className="workout-bar__title">
          <h1>{workout.name}</h1>
          <Elapsed since={workout.startedAt} />
        </div>
        <button
          type="button"
          className={`workout-bar__icon${view === 'list' ? ' workout-bar__icon--on' : ''}`}
          aria-label={S.workout.page.exerciseList}
          aria-pressed={view === 'list'}
          onClick={() => setView(view === 'list' ? 'exercise' : 'list')}
        >
          <ListChecks size={24} aria-hidden="true" />
        </button>
        <button type="button" className="workout-bar__icon" aria-label={S.workout.page.options} onClick={() => setSheet({ kind: 'menu' })}>
          <MoreHorizontal size={24} aria-hidden="true" />
        </button>
        <button type="button" className="workout-bar__finish" onClick={() => setSheet({ kind: 'finish' })}>
          {S.workout.page.finish}
        </button>
      </header>

      {view === 'exercise' && items.length > 1 && (
        <nav className="workout-dots" aria-label={S.workout.page.exercises}>
          {items.map((it, i) => {
            const list = setsByExercise.get(it.exerciseId) ?? [];
            const allDone = list.length > 0 && list.every((s) => s.completedAt !== undefined);
            return (
              <button
                key={it.exerciseId}
                type="button"
                className={`workout-dot${i === current ? ' workout-dot--on' : ''}${allDone ? ' workout-dot--done' : ''}`}
                aria-label={S.workout.page.exerciseN(i + 1, exercises[i]?.name ?? '')}
                aria-current={i === current ? 'step' : undefined}
                onClick={() => goTo(i)}
              />
            );
          })}
        </nav>
      )}

      {view === 'list' && (
        <div className="workout-list">
          <ul className="wl" aria-label={S.workout.page.exerciseList}>
            {items.map((it, i) => {
              const ex = exercises[i];
              const p = progress[i] ?? { completed: 0, total: 0 };
              const done = isExerciseDone(p);
              const started = p.completed > 0;
              const g = groups.find((x) => i >= x.start && i <= x.end);
              return (
                <Fragment key={it.exerciseId}>
                {g && g.start === i && (
                  <li className="wl-group-head" role="presentation">
                    <strong>{groupLabel(g.end - g.start + 1)}</strong>
                  </li>
                )}
                <li
                  ref={(el) => { rowRefs.current[i] = el; }}
                  className={`wl-item${g ? ' wl-item--grouped' : ''}${g && g.start === i ? ' wl-item--gfirst' : ''}${g && g.end === i ? ' wl-item--glast' : ''}${drag?.from === i ? ' wl-item--drag' : ''}`}
                  style={drag?.from === i ? { transform: `translateY(${drag.dy}px)` } : undefined}
                >
                  <button
                    type="button"
                    className={`wl-row${done ? ' wl-row--done' : started ? ' wl-row--active' : ''}${i === current ? ' wl-row--current' : ''}`}
                    aria-current={i === current ? 'true' : undefined}
                    onClick={() => openFromList(i)}
                  >
                    {ex ? <ExerciseThumb exercise={ex} size={56} /> : <span style={{ width: 56, height: 56 }} />}
                    <span className="wl-row__text">
                      <span className="wl-row__name">{ex?.name ?? S.workout.unknownExercise}</span>
                      {getLang() === 'pl' && ex?.nameEn && <span className="wl-row__pl">{ex.nameEn}</span>}
                      <span className="wl-row__progress">
                        {p.completed}/{p.total} {setsWord(p.total)}
                        {done && S.workout.page.doneSuffix}
                      </span>
                    </span>
                    {done && (
                      <span className="wl-row__badge" role="img" aria-label={S.workout.page.done}>
                        <Check size={18} strokeWidth={3} aria-hidden="true" />
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className="wl-swap"
                    aria-label={S.workout.page.swap(ex?.name ?? S.workout.unknownExercise)}
                    onClick={() => askSwap(i)}
                  >
                    <ArrowLeftRight size={20} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="wl-handle"
                    aria-label={S.workout.page.dragHandle}
                    onPointerDown={(e) => onHandleDown(e, i)}
                    onPointerMove={onHandleMove}
                    onPointerUp={(e) => onHandleUp(e, true)}
                    onPointerCancel={(e) => onHandleUp(e, false)}
                  >
                    <GripVertical size={22} aria-hidden="true" />
                  </button>
                </li>
                </Fragment>
              );
            })}
          </ul>
          <button type="button" className="workout-add" onClick={() => setSheet({ kind: 'add' })}>
            {S.workout.page.addExercisePlus}
          </button>
          {items.length > 0 && progress.every(isExerciseDone) && (
            <button type="button" className="wl-finish" onClick={() => setSheet({ kind: 'finish' })}>
              {S.workout.page.finishWorkout}
            </button>
          )}
        </div>
      )}

      <div className={`workout-pager${view === 'list' ? ' workout-pager--hidden' : ''}`} ref={pager} onScroll={onScroll} inert={view === 'list'}>
        {items.length === 0 && (
          <div className="workout-page workout-page--empty">
            <p>{S.workout.page.emptyWorkout}</p>
            <button type="button" className="plan-btn plan-btn--primary" onClick={() => setSheet({ kind: 'add' })}>
              {S.workout.page.addExercise}
            </button>
          </div>
        )}
        {items.map((it, i) => {
          const ex = exercises[i];
          return (
            <div className="workout-page" key={it.exerciseId} inert={i !== current}>
              <ExercisePanel
                workoutId={workout.id}
                index={i}
                item={it}
                exercise={ex}
                sets={setsByExercise.get(it.exerciseId) ?? []}
                lastSets={lastSets[it.exerciseId] ?? []}
                note={notes[i]?.text}
                step={ex?.weightStep ?? settings.defaultWeightStep}
                barWeight={settings.barWeight}
                plates={settings.plates}
                effort={settings.effortTarget}
                stagnating={isStagnating(recent[it.exerciseId] ?? [])}
                showRir={settings.showRir}
                restSoundPreset={settings.restSoundPreset}
                restVibration={settings.restVibration}
                askDifficulty={settings.showRir && settings.askDifficultyAfterSet}
                onInfo={(tab) => setSheet({ kind: 'info', tab })}
                onRest={() => setSheet({ kind: 'rest', index: i })}
                onConfirmRemoveSet={(set) => setSheet({ kind: 'remove-set', set })}
                onSetCompleted={(i, done) => void onSetCompleted(i, done)}
                groupChip={groupChipOf(i)}
                groupRestSec={groupAt(items, i) ? items[groupAt(items, i)!.end]?.restSec : undefined}
              />
              {i === items.length - 1 && (
                <button type="button" className="workout-add" onClick={() => setSheet({ kind: 'add' })}>
                  {S.workout.page.addExercisePlus}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <RestBar
        workoutId={workout.id}
        restEndsAt={workout.restEndsAt}
        restTotalSec={workout.restTotalSec}
        restEndedAt={workout.restEndedAt}
        preset={settings.restSoundPreset}
        ticks={settings.restTicks}
        vibration={settings.restVibration}
        background={!!settings.restBackgroundAudio && isAndroid()}
        onEnd={onRestEnd}
      />
      {banner !== null && <RestEndBanner lateMs={banner} onDismiss={hideBanner} />}

      {sheet?.kind === 'menu' && (
        <ActionSheet
          title={S.workout.page.options}
          onCancel={close}
          actions={[
            { label: S.workout.page.addExercise, kind: 'primary', onClick: () => setSheet({ kind: 'add' }) },
            ...(currentItem
              ? [
                  {
                    label: S.workout.page.swap(currentName),
                    onClick: () => askSwap(current),
                  },
                  ...(current > 0
                    ? [{ label: S.workout.page.moveUp(currentName), onClick: () => { close(); void reorder(current, current - 1); } }]
                    : []),
                  ...(current < items.length - 1
                    ? [{ label: S.workout.page.moveDown(currentName), onClick: () => { close(); void reorder(current, current + 1); } }]
                    : []),
                  ...(canLink
                    ? [{ label: S.workout.page.link, onClick: () => { close(); void linkExercises(workout.id, current); } }]
                    : []),
                  ...(currentGrouped
                    ? [{ label: S.workout.page.unlink, onClick: () => { close(); void unlinkExercise(workout.id, current); } }]
                    : []),
                  { label: S.workout.page.removeNamed(currentName), onClick: () => setSheet({ kind: 'remove-exercise' }) },
                ]
              : []),
            { label: S.workout.page.cancelWorkout, kind: 'danger' as const, onClick: () => setSheet({ kind: 'discard' }) },
            { label: S.workout.plate.close, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'finish' && (
        <ActionSheet
          title={S.workout.page.finishTitle}
          message={S.workout.page.finishMessage}
          onCancel={close}
          actions={[
            { label: S.workout.page.finishWorkout, kind: 'primary', onClick: () => void finish() },
            { label: S.workout.page.keepGoing, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'empty' && (
        <ActionSheet
          title={S.workout.page.emptyTitle}
          message={S.workout.page.emptyMessage}
          onCancel={close}
          actions={[
            { label: S.workout.page.deleteWorkout, kind: 'danger', onClick: () => void discard() },
            { label: S.workout.page.keepGoing, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'discard' && (
        <ActionSheet
          title={S.workout.page.discardTitle}
          message={S.workout.page.discardMessage}
          onCancel={close}
          actions={[
            { label: S.workout.page.deleteWorkout, kind: 'danger', onClick: () => void discard() },
            { label: S.workout.page.back, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'remove-exercise' && currentItem && (
        <ActionSheet
          title={S.workout.page.removeTitle(currentName)}
          message={currentHasDone ? S.workout.page.removeMessage : undefined}
          onCancel={close}
          actions={[
            {
              label: S.workout.page.removeExercise,
              kind: 'danger',
              onClick: () => {
                close();
                void removeExercise(workout.id, current).then(() => setIndex(Math.max(0, current - (current === items.length - 1 ? 1 : 0))));
              },
            },
            { label: S.workout.page.back, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'remove-set' && (
        <ActionSheet
          title={S.workout.page.removeSetTitle}
          onCancel={close}
          actions={[
            { label: S.workout.setEdit.remove, kind: 'danger', onClick: () => { close(); void removeSet(sheet.set.id); } },
            { label: S.workout.page.back, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'swap-refused' && (
        <ActionSheet
          title={S.workout.page.swapRefusedTitle}
          message={S.workout.page.swapRefusedMessage}
          onCancel={close}
          actions={[
            { label: S.workout.page.addExercise, kind: 'primary', onClick: () => setSheet({ kind: 'add' }) },
            { label: S.workout.page.back, onClick: close },
          ]}
        />
      )}
      {sheet?.kind === 'add' && (
        <ExercisePicker
          existingIds={items.map((i) => i.exerciseId)}
          existingLabel={S.workout.page.inWorkout}
          onDone={(ids) => addExercises(workout.id, ids)}
          onClose={close}
        />
      )}
      {sheet?.kind === 'swap' && items[sheet.index] && (
        <ExercisePicker
          title={S.workout.page.swap(exercises[sheet.index]?.name ?? S.workout.unknownExercise)}
          replacing={items[sheet.index].exerciseId}
          single
          existingIds={items.map((i) => i.exerciseId)}
          existingLabel={S.workout.page.inWorkout}
          onDone={([id]) => swapExercise(workout.id, sheet.index, id)}
          onClose={close}
        />
      )}
      {sheet?.kind === 'rest' && items[sheet.index] && (() => {
        const g = groupAt(items, sheet.index);
        const at = g ? g.end : sheet.index;
        return (
          <RestEditSheet
            exerciseName={exercises[sheet.index]?.name ?? S.workout.unknownExercise}
            restSec={items[at].restSec}
            inRound={g !== null}
            fromPlan={!!workout.planId && !!workout.dayId}
            onSave={(sec, alsoPlan) => { close(); void setExerciseRest(workout.id, sheet.index, sec, alsoPlan); }}
            onClose={close}
          />
        );
      })()}
      {sheet?.kind === 'info' && currentItem && (
        <ExerciseInfoSheet
          exerciseId={currentItem.exerciseId}
          exerciseName={currentName}
          workoutId={workout.id}
          tab={sheet.tab}
          onTab={(tab) => setSheet({ kind: 'info', tab })}
          onClose={close}
        />
      )}
    </div>
  );
}
