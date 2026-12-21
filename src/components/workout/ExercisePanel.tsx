import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calculator, Check, Minus, Plus, Pencil } from 'lucide-react';
import PlateCalculatorSheet from '../PlateCalculatorSheet';
import DifficultySheet from './DifficultySheet';
import { rirToRpeLabel } from '../../data/difficulty';
import type { Exercise, Measure, RestSoundPreset, WorkoutExercise, WorkoutSet } from '../../data/types';
import { formatDistance, formatDuration, measureOf, parseDuration } from '../../data/measure';
import Stopwatch from './Stopwatch';
import { formatKg, formatSetShort, parseWeight } from '../../data/progression';
import { setTargets, timeTargets, type EffortTarget } from '../../data/setTargets';
import ProgressionHelpSheet from './ProgressionHelpSheet';
import { formatReps, formatRest } from '../../data/plans';
import { setsLabel } from '../../data/plural';
import {
  addSet,
  bumpSet,
  completeSet,
  removeSet,
  replaceWarmups,
  scaleWorkingWeights,
  uncompleteSet,
  updateSet,
} from '../../data/workouts';
import { unlockAudio } from '../../audio/beep';
import { haptic } from '../../haptics';
import type { InfoTab } from './ExerciseInfoSheet';
import WarmupSheet from './WarmupSheet';
import { warmupRamp } from '../../data/warmup';
import { S } from '../../i18n';

interface Props {
  workoutId: string;
  index: number;
  item: WorkoutExercise;
  exercise?: Exercise;
  sets: WorkoutSet[];
  /** Completed sets of the last finished workout with this exercise. */
  lastSets: WorkoutSet[];
  note?: string;
  step: number;
  /** Default bar weight and available plates (Ustawienia), for the warm-up generator. */
  barWeight: number;
  plates: number[];
  showRir: boolean;
  /** End sound / vibration of the stopwatch (same as the rest timer). */
  restSoundPreset: RestSoundPreset;
  restVibration: boolean;
  /** How hard the owner wants to train (Ustawienia). */
  effort: EffortTarget;
  /** Last 3 sessions brought no progress. */
  stagnating: boolean;
  /** Open the difficulty sheet right after "Zalicz serię". */
  askDifficulty?: boolean;
  onInfo: (tab: InfoTab) => void;
  /** Opens the rest-length sheet (tap on "przerwa 2:00"). */
  onRest?: () => void;
  onConfirmRemoveSet: (set: WorkoutSet) => void;
  /** Called after "Zalicz serię"; exerciseDone = it was the last uncompleted set of this exercise. */
  onSetCompleted?: (index: number, exerciseDone: boolean) => void;
  /** Superset / circuit chip above the name, e.g. "Superseria 1/2 · dalej: Wiosłowanie". */
  groupChip?: string;
  /** Rest after the round (restSec of the group's last item); set only for grouped items. */
  groupRestSec?: number;
}

function targetLine(item: WorkoutExercise, measure: Measure): string {
  if (measure === 'reps') return S.workout.panel.repsLine(item.sets, formatReps(item));
  if (measure === 'time' && item.targetSec) return `${item.sets} × ${formatDuration(item.targetSec)}`;
  if (measure === 'distance' && item.targetM) return `${item.sets} × ${formatDistance(item.targetM, 'distance')}`;
  if (measure === 'timeDistance' && item.targetSec) {
    return `${item.sets} × ${item.targetSec % 60 === 0 ? S.workout.panel.minutes(item.targetSec / 60) : formatDuration(item.targetSec)}`;
  }
  return setsLabel(item.sets);
}

/** Row text of a time / distance set (formatSetShort, but never an empty "0x0"). */
function timedText(s: WorkoutSet, measure: Measure): string {
  if ((s.durationSec ?? 0) > 0 || (s.distanceM ?? 0) > 0) return formatSetShort(s);
  const kg = s.weight > 0 ? `${formatKg(s.weight)} kg · ` : '';
  return kg + (measure === 'distance' ? '0 m' : '0:00');
}

function setLabel(sets: WorkoutSet[], set: WorkoutSet): string {
  const same = sets.filter((s) => s.warmup === set.warmup);
  const n = same.findIndex((s) => s.id === set.id) + 1;
  return set.warmup ? `${S.workout.warmupSheet.rowPrefix}${n}` : `${n}`;
}

/** Text field that saves every valid value as it is typed and tidies up on blur. */
function NumberField({
  value,
  label,
  decimal,
  onCommit,
  format,
  parse: parseText,
}: {
  value: number;
  label: string;
  decimal: boolean;
  onCommit: (n: number) => void;
  format?: (n: number) => string;
  parse?: (t: string) => number | null;
}) {
  const shown = format ? format(value) : decimal ? formatKg(value) : String(value);
  const [text, setText] = useState(shown);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(shown);
  }, [shown, focused]);
  const parse = (t: string) => {
    if (parseText) return parseText(t);
    const n = parseWeight(t);
    return n === null ? null : decimal ? n : Math.round(n);
  };
  return (
    <input
      className="set-editor__input"
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      onFocus={(e) => {
        setFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => {
        setText(e.target.value);
        const n = parse(e.target.value);
        if (n !== null) onCommit(n);
      }}
      onBlur={() => {
        setFocused(false);
        setText(shown);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

/**
 * Smoothly scrolls the nearest vertical scroller (or the page) so `el` is fully visible,
 * clear of the top bar and the rest bar. Only vertical: `scrollIntoView` would also move the
 * horizontal exercise pager (e.g. back from a superset partner).
 */
function revealVertically(el: HTMLElement, top = 72, bottom = 120): void {
  let scroller: HTMLElement | null = el.parentElement;
  while (scroller && !(/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight)) {
    scroller = scroller.parentElement;
  }
  const box = el.getBoundingClientRect();
  const view = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
  let delta = 0;
  if (box.top < view.top + top) delta = box.top - view.top - top;
  else if (box.bottom > view.bottom - bottom) delta = Math.min(box.bottom - view.bottom + bottom, box.top - view.top - top);
  if (delta === 0) return;
  if (scroller) scroller.scrollBy({ top: delta, behavior: 'smooth' });
  else window.scrollBy({ top: delta, behavior: 'smooth' });
}

export default function ExercisePanel({
  workoutId,
  index,
  item,
  exercise,
  sets,
  lastSets,
  note,
  step,
  barWeight,
  plates,
  showRir,
  effort,
  stagnating,
  askDifficulty = false,
  restSoundPreset,
  restVibration,
  onInfo,
  onRest,
  onConfirmRemoveSet,
  onSetCompleted,
  groupChip,
  groupRestSec,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [warmupOpen, setWarmupOpen] = useState(false);
  const [diffSetId, setDiffSetId] = useState<string | null>(null);
  const pendingDone = useRef(false);
  const completing = useRef(new Set<string>()); // a quick double tap on "done" must count a set once
  // "Zalicz serię" with the stopwatch still running saves its time; then the stopwatch starts afresh.
  const stopwatchSec = useRef<(() => number) | null>(null);
  const [stopwatchRun, setStopwatchRun] = useState(0);
  const pendingExerciseDone = useRef(false);
  const diffSet = sets.find((s) => s.id === diffSetId);
  // The set just ticked off plays the green fill + check pop once.
  const [justDone, setJustDone] = useState<string | null>(null);
  useEffect(() => {
    if (!justDone) return;
    const id = setTimeout(() => setJustDone(null), 500);
    return () => clearTimeout(id);
  }, [justDone]);
  const editorRef = useRef<HTMLDivElement>(null);
  // Set by a tap on a row or a completed set (not on first render): bring the editor into view.
  const revealEditor = useRef(false);
  const selected =
    sets.find((s) => s.id === selectedId) ?? sets.find((s) => s.completedAt === undefined) ?? sets.at(-1);

  useEffect(() => {
    if (!revealEditor.current) return;
    revealEditor.current = false;
    // The whole set (its row + the editor), so the tapped row stays visible above the editor.
    const li = editorRef.current?.closest('li');
    if (li) revealVertically(li);
  }, [selected?.id]);

  const lastWorking = lastSets.filter((s) => !s.warmup);
  const workingSets = sets.filter((s) => !s.warmup);
  const targets = setTargets({
    lastWorking,
    count: workingSets.length,
    repsMin: item.repsMin,
    repsMax: item.repsMax,
    step,
    effort,
    // Sets already done today steer the next set's hint (too heavy, hard, easy).
    today: workingSets.map((s) => (s.completedAt !== undefined ? { weight: s.weight, reps: s.reps, rir: s.rir } : undefined)),
  });
  const measure = measureOf(exercise);
  const isReps = measure === 'reps';
  const timeT = timeTargets({
    lastDurations: lastWorking.map((s) => s.durationSec ?? 0),
    count: workingSets.length,
    targetSec: item.targetSec,
  });
  const timeStep = measure === 'timeDistance' ? 30 : 5;
  const distStep = measure === 'timeDistance' ? 100 : 5;
  const selectedWorkingIndex = selected && !selected.warmup ? workingSets.findIndex((s) => s.id === selected.id) : -1;
  const [deloaded, setDeloaded] = useState(false);
  // After "Zastosuj −10%" the old target no longer matches the weights, so no reason line.
  const reason =
    !deloaded && selected && selected.completedAt === undefined && selectedWorkingIndex >= 0
      ? measure === 'reps'
        ? targets[selectedWorkingIndex]?.text
        : measure === 'time'
          ? timeT[selectedWorkingIndex]?.text
          : lastWorking.length > 0
            ? S.workout.targets.likeLast
            : undefined
      : undefined;
  // The hint's values, offered with a "Zastosuj" button — never written into the set on its own.
  const suggestion: { label: string; patch: Partial<WorkoutSet> } | null = (() => {
    if (!reason || !selected) return null;
    if (measure === 'reps') {
      const t = targets[selectedWorkingIndex];
      // "Pierwszy raz" is advice only: there are no numbers to put into the set yet.
      if (!t || t.reason === 'first' || (t.weight === selected.weight && t.reps === selected.reps)) return null;
      const kg = t.weight > 0 ? `${formatKg(t.weight)} kg × ` : '';
      return { label: `${kg}${t.reps}`, patch: { weight: t.weight, reps: t.reps } };
    }
    if (measure === 'time') {
      const t = timeT[selectedWorkingIndex];
      if (!t || !t.text || t.durationSec === selected.durationSec) return null;
      return { label: formatDuration(t.durationSec), patch: { durationSec: t.durationSec } };
    }
    return null;
  })();
  const firstWork = workingSets[0]?.weight ?? 0;
  const isBarbell = exercise?.equipment === 'barbell' || exercise?.equipment === 'e-z curl bar';
  const ramp = warmupRamp({
    work: firstWork,
    bar: isBarbell ? (exercise?.barWeight ?? barWeight) : null,
    plates,
    step,
  });
  // Only rep sets: a timed set has no reps to compare, so the check would always say "no progress".
  const showStagnation = isReps && stagnating && (deloaded || !workingSets.some((s) => s.completedAt !== undefined));

  const complete = async (set: WorkoutSet) => {
    unlockAudio(); // must stay synchronous inside the tap (iOS audio unlock)
    if (completing.current.has(set.id)) return; // only the same set is blocked, never the next one
    completing.current.add(set.id);
    const sec = stopwatchSec.current?.() ?? 0;
    try {
      if (sec > 0) await updateSet(set.id, { durationSec: sec });
      await completeSet(set.id);
    } finally {
      completing.current.delete(set.id);
    }
    haptic('tick');
    setStopwatchRun((n) => n + 1);
    setJustDone(set.id);
    revealEditor.current = true;
    setSelectedId(null); // move on to the next undone set
    const exerciseDone = sets.every((s) => s.id === set.id || s.completedAt !== undefined);
    if (askDifficulty && showRir) {
      setDiffSetId(set.id);
      // Moving on (next exercise / superset partner) waits until the difficulty sheet is closed.
      pendingDone.current = true;
      pendingExerciseDone.current = exerciseDone;
    } else onSetCompleted?.(index, exerciseDone);
  };

  const closeDifficulty = () => {
    setDiffSetId(null);
    if (pendingDone.current) {
      pendingDone.current = false;
      onSetCompleted?.(index, pendingExerciseDone.current);
    }
  };

  // Weight: first for rep sets; for time / distance sets it is optional, so it comes after them.
  const weightField = selected ? (
    <div className="set-editor__field">
      <span className="set-editor__label">
        {isReps ? S.workout.setEdit.weightKg : S.workout.panel.weightOptional}
        <button
          type="button"
          className="set-editor__calc"
          aria-label={S.workout.plate.title}
          onClick={() => setCalcOpen(true)}
        >
          <Calculator size={18} aria-hidden="true" />
        </button>
      </span>
      <div className="set-editor__stepper">
        <button
          type="button"
          aria-label={S.workout.panel.lessKg}
          onClick={() => void bumpSet(selected.id, 'weight', -step)}
        >
          <Minus size={22} aria-hidden="true" />
        </button>
        <NumberField
          label={S.workout.setEdit.weight}
          decimal
          value={selected.weight}
          onCommit={(n) => void updateSet(selected.id, { weight: n })}
        />
        <button
          type="button"
          aria-label={S.workout.panel.moreKg}
          onClick={() => void bumpSet(selected.id, 'weight', step)}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;
  // The open set's editor sits right under its row (one open at a time).
  const editor = selected ? (
        <div ref={editorRef} className={`set-editor${selected.completedAt !== undefined ? ' set-editor--done' : ''}`}>
          <p className="set-editor__title">
            {selected.warmup ? S.workout.setEdit.warmup : S.workout.panel.setWord} {setLabel(sets, selected).replace(S.workout.warmupSheet.rowPrefix, '')}
            {selected.completedAt !== undefined && <span className="set-editor__badge">{S.workout.panel.doneBadge}</span>}
          </p>
          {reason && (
            <div className="set-editor__reasonrow">
              <p className="set-editor__reason">{reason}</p>
              {suggestion && (
                <button
                  type="button"
                  className="set-editor__apply"
                  onClick={() => void updateSet(selected.id, suggestion.patch)}
                >
                  {S.workout.panel.apply(suggestion.label)}
                </button>
              )}
              <button
                type="button"
                className="set-editor__help"
                aria-label={S.workout.help.title}
                onClick={() => setHelpOpen(true)}
              >
                ?
              </button>
            </div>
          )}
          {isReps && weightField}
          {isReps ? (
            <div className="set-editor__field">
              <span className="set-editor__label">{S.workout.setEdit.reps}</span>
              <div className="set-editor__stepper">
                <button
                  type="button"
                  aria-label={S.workout.panel.fewerReps}
                  onClick={() => void bumpSet(selected.id, 'reps', -1)}
                >
                  <Minus size={22} aria-hidden="true" />
                </button>
                <NumberField
                  label={S.workout.setEdit.reps}
                  decimal={false}
                  value={selected.reps}
                  onCommit={(n) => void updateSet(selected.id, { reps: n })}
                />
                <button
                  type="button"
                  aria-label={S.workout.panel.moreReps}
                  onClick={() => void bumpSet(selected.id, 'reps', 1)}
                >
                  <Plus size={22} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <>
              {measure !== 'distance' && (
                <div className="set-editor__field">
                  <span className="set-editor__label">{S.workout.panel.time}</span>
                  <div className="set-editor__stepper">
                    <button
                      type="button"
                      aria-label={S.workout.panel.lessTime}
                      onClick={() => void bumpSet(selected.id, 'durationSec', -timeStep)}
                    >
                      <Minus size={22} aria-hidden="true" />
                    </button>
                    <NumberField
                      label={S.workout.panel.time}
                      decimal={false}
                      value={selected.durationSec ?? 0}
                      format={formatDuration}
                      parse={parseDuration}
                      onCommit={(n) => void updateSet(selected.id, { durationSec: n })}
                    />
                    <button
                      type="button"
                      aria-label={S.workout.panel.moreTime}
                      onClick={() => void bumpSet(selected.id, 'durationSec', timeStep)}
                    >
                      <Plus size={22} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
              {measure !== 'time' && (
                <div className="set-editor__field">
                  <span className="set-editor__label">{measure === 'distance' ? S.workout.panel.distanceM : S.workout.panel.distanceKm}</span>
                  <div className="set-editor__stepper">
                    <button
                      type="button"
                      aria-label={S.workout.panel.lessDistance}
                      onClick={() => void bumpSet(selected.id, 'distanceM', -distStep)}
                    >
                      <Minus size={22} aria-hidden="true" />
                    </button>
                    <NumberField
                      label={S.workout.panel.distance}
                      decimal={measure === 'timeDistance'}
                      value={selected.distanceM ?? 0}
                      format={measure === 'timeDistance' ? (m) => formatKg(m / 1000) : undefined}
                      parse={
                        measure === 'timeDistance'
                          ? (t) => {
                              const n = parseWeight(t);
                              return n === null ? null : Math.round(n * 1000);
                            }
                          : undefined
                      }
                      onCommit={(n) => void updateSet(selected.id, { distanceM: n })}
                    />
                    <button
                      type="button"
                      aria-label={S.workout.panel.moreDistance}
                      onClick={() => void bumpSet(selected.id, 'distanceM', distStep)}
                    >
                      <Plus size={22} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
              {weightField}
              {measure !== 'distance' && selected.completedAt === undefined && (
                <Stopwatch
                  key={stopwatchRun}
                  runningSec={stopwatchSec}
                  targetSec={measure === 'time' ? (timeT[Math.max(0, selectedWorkingIndex)]?.durationSec ?? item.targetSec) : item.targetSec}
                  preset={restSoundPreset}
                  vibration={restVibration}
                  onStop={(sec) => void updateSet(selected.id, { durationSec: sec })}
                />
              )}
            </>
          )}
          {showRir && (
            <div className="set-editor__field set-editor__field--inline">
              <span className="set-editor__label">{S.workout.setEdit.difficulty}</span>
              <button
                type="button"
                className={`set-editor__diff${selected.rir !== undefined ? ' set-editor__diff--set' : ''}`}
                aria-label={S.workout.setEdit.difficultyOf(selected.rir !== undefined ? rirToRpeLabel(selected.rir) : S.workout.setEdit.rateLower)}
                onClick={() => setDiffSetId(selected.id)}
              >
                {selected.rir !== undefined ? rirToRpeLabel(selected.rir) : S.workout.setEdit.rate}
              </button>
            </div>
          )}
          {isReps && (
          <label className="set-editor__warmup">
            <input
              type="checkbox"
              checked={selected.warmup}
              onChange={(e) => void updateSet(selected.id, { warmup: e.target.checked })}
            />
            {S.workout.setEdit.warmup}
          </label>
          )}
          {selected.completedAt === undefined ? (
            <button type="button" className="set-editor__complete" onClick={() => void complete(selected)}>
              <Check size={22} strokeWidth={3} aria-hidden="true" /> {S.workout.panel.completeSet}
            </button>
          ) : (
            <button type="button" className="set-editor__undo" onClick={() => void uncompleteSet(selected.id)}>
              {S.workout.panel.undo}
            </button>
          )}
          <div className="set-editor__more">
            <button type="button" onClick={() => void addSet(workoutId, index).then(() => setSelectedId(null))}>
              {S.workout.panel.plusSet}
            </button>
            {isReps && firstWork > 0 && (
              <button type="button" onClick={() => setWarmupOpen(true)}>
                {S.workout.panel.pickWarmup}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (selected.completedAt !== undefined) onConfirmRemoveSet(selected);
                else void removeSet(selected.id).then(() => setSelectedId(null));
              }}
            >
              {S.workout.setEdit.remove}
            </button>
          </div>
        </div>
  ) : null;

  return (
    <section className="ex-panel" aria-label={exercise?.name ?? S.workout.panel.exercise}>
      {groupChip && <p className="ex-panel__group">{groupChip}</p>}
      <h2 className="ex-panel__name">{exercise?.name ?? S.workout.unknownExercise}</h2>
      <p className="ex-panel__target">
        {targetLine(item, measure)} ·{' '}
        <button type="button" className="ex-panel__rest" aria-label={S.workout.restEdit.change} onClick={onRest} disabled={!onRest}>
          {groupRestSec !== undefined ? S.workout.panel.restAfterRound(formatRest(groupRestSec)) : S.workout.panel.rest(formatRest(item.restSec))}
          <Pencil size={13} aria-hidden="true" />
        </button>
      </p>

      <div className="ex-panel__info">
        <button type="button" onClick={() => onInfo('opis')}>{S.workout.info.tabDescription}</button>
        <button type="button" onClick={() => onInfo('historia')}>{S.workout.info.tabHistory}</button>
        <button type="button" onClick={() => onInfo('notatki')}>{S.workout.info.tabNotes}</button>
        <button type="button" onClick={() => onInfo('statystyki')}>{S.workout.info.tabStats}</button>
      </div>

      {note && (
        <button type="button" className="ex-panel__note" onClick={() => onInfo('notatki')}>
          {note}
        </button>
      )}

      {lastWorking.length > 0 && (
        <div className="ex-panel__hint">
          <p className="ex-panel__last">
            {S.workout.panel.last(lastWorking.map(formatSetShort).join(', '))}
          </p>
        </div>
      )}

      {showStagnation && (
        <div className="ex-panel__stagnation">
          {deloaded ? (
            <p>{S.workout.panel.deloaded}</p>
          ) : (
            <>
              <p>{S.workout.panel.stagnation}</p>
              <button
                type="button"
                className="ex-panel__apply"
                onClick={() => void scaleWorkingWeights(workoutId, item.exerciseId, step).then(() => setDeloaded(true))}
              >
                {S.workout.panel.applyDeload}
              </button>
            </>
          )}
        </div>
      )}

      <ol className="set-list" aria-label={S.workout.panel.sets}>
        {sets.map((s) => {
          const done = s.completedAt !== undefined;
          const isSel = s.id === selected?.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={`set-row${done ? ' set-row--done' : ''}${done && s.id === justDone ? ' set-row--just-done' : ''}${isSel ? ' set-row--selected' : ''}${s.warmup ? ' set-row--warmup' : ''}`}
                aria-current={isSel ? 'true' : undefined}
                aria-label={S.workout.panel.rowLabel(setLabel(sets, s), isReps ? `${formatKg(s.weight)} kg × ${s.reps}` : timedText(s, measure), s.rir !== undefined ? rirToRpeLabel(s.rir) : '', done)}
                onClick={() => {
                  revealEditor.current = true;
                  setSelectedId(s.id);
                }}
              >
                <span className="set-row__num">{setLabel(sets, s)}</span>
                <span className="set-row__val">
                  {isReps ? (
                    <>
                      {formatKg(s.weight)} <small>kg</small> × {s.reps}
                    </>
                  ) : (
                    timedText(s, measure)
                  )}
                  {s.rir !== undefined && <small className="set-row__rir"> · {rirToRpeLabel(s.rir)}</small>}
                </span>
                <span className="set-row__check" aria-hidden="true">{done && <Check size={18} strokeWidth={3} />}</span>
              </button>
              {isSel && editor}
            </li>
          );
        })}
      </ol>

      {!selected && (
        <button type="button" className="set-editor__complete" onClick={() => void addSet(workoutId, index)}>
          {S.workout.panel.addSet}
        </button>
      )}
      {/* Sheets go to <body>: inside the swiping pager they would move with the exercise (0.9.15). */}
      {createPortal(
      <>
      {warmupOpen && (
        <WarmupSheet
          work={firstWork}
          ramp={ramp}
          replaces={sets.some((s) => s.warmup && s.completedAt === undefined)}
          onAdd={() => void replaceWarmups(workoutId, item.exerciseId, ramp).then(() => { setWarmupOpen(false); setSelectedId(null); })}
          onClose={() => setWarmupOpen(false)}
        />
      )}
      {helpOpen && <ProgressionHelpSheet onClose={() => setHelpOpen(false)} />}
      {diffSet && <DifficultySheet set={diffSet} onClose={closeDifficulty} />}
      {calcOpen && selected && (
        <PlateCalculatorSheet
          initialWeight={selected.weight}
          exercise={exercise}
          onUse={(kg) => void updateSet(selected.id, { weight: kg })}
          onClose={() => setCalcOpen(false)}
        />
      )}
      </>,
      document.body,
      )}
    </section>
  );
}
