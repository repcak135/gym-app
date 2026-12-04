import { useState } from 'react';

import { REST_OPTIONS, formatRest } from '../../data/plans';
import { S } from '../../i18n';
import '../Sheet.css';
import '../SetEditSheet.css';

interface RestEditSheetProps {
  exerciseName: string;
  restSec: number;
  /** The rest is shared by a superset round. */
  inRound: boolean;
  /** The workout was started from a plan day, so "save in the plan too" makes sense. */
  fromPlan: boolean;
  onSave: (restSec: number, alsoPlan: boolean) => void;
  onClose: () => void;
}

/** Live workout: change one exercise's rest length (tap on "przerwa 2:00"). */
export default function RestEditSheet({ exerciseName, restSec, inRound, fromPlan, onSave, onClose }: RestEditSheetProps) {
  const [value, setValue] = useState(restSec);
  const [alsoPlan, setAlsoPlan] = useState(false);
  const options = REST_OPTIONS.includes(restSec) ? REST_OPTIONS : [...REST_OPTIONS, restSec].sort((a, b) => a - b);
  const title = S.workout.restEdit.title(exerciseName);
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={title} aria-modal="true" className="sheet">
        <div className="sheet__handle" aria-hidden="true" />
        <div className="confirm-sheet__body">
          <p className="confirm-sheet__title">{title}</p>
          <label className="name-sheet__label">
            {S.workout.restEdit.label}
            <select
              className="name-sheet__input"
              aria-label={S.workout.restEdit.label}
              value={value}
              onChange={(e) => setValue(Number(e.target.value))}
            >
              {options.map((s) => <option key={s} value={s}>{formatRest(s)}</option>)}
            </select>
          </label>
          {inRound && <p className="plan-muted">{S.workout.restEdit.roundNote}</p>}
          {fromPlan && (
            <label className="set-edit__switch">
              <span>{S.workout.restEdit.alsoPlan}</span>
              <input type="checkbox" role="switch" checked={alsoPlan} onChange={(e) => setAlsoPlan(e.target.checked)} />
            </label>
          )}
          <div className="confirm-sheet__actions">
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--primary" onClick={() => onSave(value, alsoPlan)}>
              {S.workout.restEdit.save}
            </button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onClose}>
              {S.workout.restEdit.cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
