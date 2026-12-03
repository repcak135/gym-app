import { useState } from 'react';
import { Link } from 'react-router';

import type { UserDataCounts } from '../data/wipe';
import { setsLabel, workoutsLabel } from '../data/plural';
import { S } from '../i18n';
import './Sheet.css';
import './DeleteDataSheet.css';

export type DeleteMode = 'imported' | 'all';

export const isDeleteWord = (text: string) => {
  const t = text.trim().toLocaleUpperCase('pl-PL');
  return S.settings.deleteData.confirmWords.includes(t);
};

/** Lines describing what a deletion removes. */
export function deletionSummary(mode: DeleteMode, c: UserDataCounts): string[] {
  if (mode === 'imported') return [`${workoutsLabel(c.importedWorkouts)}, ${setsLabel(c.importedSets)}`];
  const lines = [`${workoutsLabel(c.workouts)}, ${setsLabel(c.sets)}`];
  lines.push(S.settings.deleteData.plans(c.plans));
  lines.push(S.settings.deleteData.notes(c.notes));
  lines.push(S.settings.deleteData.measurements(c.measurements));
  lines.push(S.settings.deleteData.customExercises(c.customExercises));
  lines.push(S.settings.deleteData.settingsReset);
  return lines;
}

interface Props {
  mode: DeleteMode;
  counts: UserDataCounts;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function DeleteDataSheet({ mode, counts, busy, onConfirm, onCancel }: Props) {
  const [text, setText] = useState('');
  const title = mode === 'imported' ? S.settings.deleteData.importedTitle : S.settings.deleteData.allTitle;
  const ok = isDeleteWord(text) && !busy;

  return (
    <div
      className="sheet-backdrop sheet-backdrop--top"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}
    >
      <div role="dialog" aria-label={title} aria-modal="true" className="sheet">
        <div className="confirm-sheet__body">
          <p className="confirm-sheet__title">{title}</p>
          <p className="action-sheet__message">
            {mode === 'imported'
              ? S.settings.deleteData.importedDescription
              : S.settings.deleteData.allDescription}
          </p>
          <ul className="del-sheet__list" aria-label={S.settings.deleteData.listAria}>
            {deletionSummary(mode, counts).map((l) => <li key={l}>{l}</li>)}
          </ul>
          <Link to="/ustawienia/kopia" className="del-sheet__backup" onClick={onCancel}>
            {S.settings.deleteData.backupLink}
          </Link>
          <label className="name-sheet__label">
            {S.settings.deleteData.confirmPrompt}
            <input
              className="name-sheet__input"
              type="text"
              autoFocus
              autoCapitalize="characters"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="confirm-sheet__actions">
            <button
              type="button"
              className="confirm-sheet__btn confirm-sheet__btn--danger"
              disabled={!ok}
              onClick={onConfirm}
            >
              {busy ? S.settings.deleteData.deleting : S.settings.delete}
            </button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onCancel}>
              {S.settings.cancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
