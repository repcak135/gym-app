import { useState } from 'react';

import type { Measure, WorkoutSet } from '../data/types';
import { updateSet, removeSet } from '../data/workouts';
import { formatKg, parseWeight } from '../data/progression';
import { formatDuration, parseDuration } from '../data/measure';
import { rirToRpeLabel } from '../data/difficulty';
import DifficultySheet from './workout/DifficultySheet';
import { S } from '../i18n';
import './Sheet.css';
import './SetEditSheet.css';

interface SetEditSheetProps {
  set: WorkoutSet;
  measure?: Measure;
  showRir: boolean;
  onClose: () => void;
}

export default function SetEditSheet({ set, measure = 'reps', showRir, onClose }: SetEditSheetProps) {
  const [weightText, setWeightText] = useState(formatKg(set.weight));
  const [repsText, setRepsText] = useState(String(set.reps));
  // Keep old values editable even after a measure override (0.9.48).
  const hasTime = measure === 'time' || measure === 'timeDistance' || set.durationSec !== undefined;
  const hasDistance = measure === 'distance' || measure === 'timeDistance' || set.distanceM !== undefined;
  const [timeText, setTimeText] = useState(formatDuration(set.durationSec ?? 0));
  const [distText, setDistText] = useState(String(set.distanceM ?? 0));
  const [warmup, setWarmup] = useState(set.warmup);
  const [rir, setRir] = useState<number | undefined>(set.rir);
  const [diffOpen, setDiffOpen] = useState(false);

  async function save() {
    const weight = parseWeight(weightText) ?? set.weight;
    const parsedReps = Number.parseInt(repsText, 10);
    const reps = Number.isFinite(parsedReps) && parsedReps >= 0 ? parsedReps : set.reps;
    const sec = parseDuration(timeText);
    const meters = parseWeight(distText);
    await updateSet(set.id, {
      weight,
      reps,
      warmup,
      rir: rir ?? null,
      // An empty or unreadable value keeps the old one.
      ...(hasTime ? { durationSec: sec === 0 ? null : sec ?? set.durationSec } : {}),
      ...(hasDistance ? { distanceM: meters === 0 ? null : meters ?? set.distanceM } : {}),
    });
    onClose();
  }

  async function remove() {
    await removeSet(set.id);
    onClose();
  }

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={S.workout.setEdit.title} aria-modal="true" className="sheet">
        <div className="sheet__handle" aria-hidden="true" />
        <div className="confirm-sheet__body">
          <div className="set-edit__fields">
            <label className="name-sheet__label">
              {S.workout.setEdit.weightKg}
              <input
                className="name-sheet__input"
                aria-label={S.workout.setEdit.weight}
                type="text"
                inputMode="decimal"
                value={weightText}
                onChange={(e) => setWeightText(e.target.value)}
              />
            </label>
            {hasTime && (
              <label className="name-sheet__label">
                {S.workout.panel.time}
                <input
                  className="name-sheet__input"
                  aria-label={S.workout.panel.time}
                  type="text"
                  value={timeText}
                  onChange={(e) => setTimeText(e.target.value)}
                />
              </label>
            )}
            {hasDistance && (
              <label className="name-sheet__label">
                {S.workout.panel.distanceM}
                <input
                  className="name-sheet__input"
                  aria-label={S.workout.panel.distanceM}
                  type="text"
                  inputMode="decimal"
                  value={distText}
                  onChange={(e) => setDistText(e.target.value)}
                />
              </label>
            )}
            {(measure === 'reps' || set.reps > 0) && (
              <label className="name-sheet__label">
                {S.workout.setEdit.reps}
                <input
                  className="name-sheet__input"
                  aria-label={S.workout.setEdit.reps}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={repsText}
                  onChange={(e) => setRepsText(e.target.value)}
                />
              </label>
            )}
          </div>

          <label className="set-edit__switch">
            <span>{S.workout.setEdit.warmup}</span>
            <input type="checkbox" role="switch" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} />
          </label>

          {(showRir || set.rir !== undefined) && (
            <div className="set-edit__switch">
              <span>{S.workout.setEdit.difficulty}</span>
              <button
                type="button"
                className="set-edit__chip"
                aria-label={S.workout.setEdit.difficultyOf(rir !== undefined ? rirToRpeLabel(rir) : S.workout.setEdit.rateLower)}
                onClick={() => setDiffOpen(true)}
              >
                {rir !== undefined ? rirToRpeLabel(rir) : S.workout.setEdit.rate}
              </button>
            </div>
          )}
          {diffOpen && (
            <DifficultySheet
              set={{ ...set, rir }}
              onClose={() => setDiffOpen(false)}
              onPick={(v) => setRir(v === null ? undefined : v)}
            />
          )}

          <div className="confirm-sheet__actions">
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--primary" onClick={() => void save()}>
              {S.workout.setEdit.save}
            </button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" onClick={() => void remove()}>
              {S.workout.setEdit.remove}
            </button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onClose}>
              {S.workout.setEdit.cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
