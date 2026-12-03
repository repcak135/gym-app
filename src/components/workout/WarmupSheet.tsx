import { X } from 'lucide-react';
import '../Sheet.css';
import './DifficultySheet.css';
import './WarmupSheet.css';
import { formatKg } from '../../data/progression';
import { S } from '../../i18n';

interface Props {
  work: number;
  ramp: { weight: number; reps: number }[];
  /** The exercise already has not-yet-done warm-ups that this would replace. */
  replaces: boolean;
  onAdd: () => void;
  onClose: () => void;
}

export default function WarmupSheet({ work, ramp, replaces, onAdd, onClose }: Props) {
  const title = S.workout.warmupSheet.title(formatKg(work));
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={title} aria-modal="true" className="sheet diff-sheet warmup-sheet">
        <button type="button" className="diff-sheet__close" aria-label={S.workout.warmupSheet.close} onClick={onClose}>
          <X size={22} aria-hidden="true" />
        </button>
        <div className="diff-sheet__head">
          <h2 className="diff-sheet__title">{title}</h2>
        </div>
        <div className="warmup-sheet__body">
          {ramp.length === 0 ? (
            <>
              <p>{S.workout.warmupSheet.notNeeded}</p>
              <button type="button" className="warmup-sheet__btn" onClick={onClose}>
                {S.workout.warmupSheet.close}
              </button>
            </>
          ) : (
            <>
              <ol className="warmup-sheet__list" aria-label={S.workout.warmupSheet.proposed}>
                {ramp.map((r, i) => (
                  <li key={i}>
                    <span className="warmup-sheet__num">{S.workout.warmupSheet.rowPrefix}{i + 1}</span>
                    <span>{formatKg(r.weight)} kg × {r.reps}</span>
                  </li>
                ))}
              </ol>
              <p>{S.workout.warmupSheet.explain}</p>
              {replaces && <p className="warmup-sheet__replace">{S.workout.warmupSheet.replace}</p>}
              <button type="button" className="warmup-sheet__btn warmup-sheet__btn--primary" onClick={onAdd}>
                {S.workout.warmupSheet.add}
              </button>
              <button type="button" className="warmup-sheet__btn" onClick={onClose}>
                {S.workout.warmupSheet.cancel}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
