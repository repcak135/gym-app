import { S } from '../i18n';
import { exercisesLabel } from '../pages/planFormat';
import type { ExerciseSplit } from '../hooks/useExerciseFinder';
import '../pages/ExercisesPage.css';

/** "Klasyczne · 222 ćwiczenia   [+ Zaawansowane (4344)]", over the list in the tab and in the picker. */
export default function AdvancedToggle({ split, onToggle }: {
  split: ExerciseSplit;
  onToggle: (advanced: boolean) => void;
}) {
  const T = S.exercises.advanced;
  const { classicCount, advancedCount, mode } = split;
  const total = classicCount + advancedCount;
  const label = exercisesLabel(mode === 'classic' ? classicCount : total);
  const prefix = total === 0 ? '' : mode === 'classic' ? `${T.classic} · ` : mode === 'advancedOnly' ? `${T.advanced} · ` : '';
  return (
    <div className="exercises-level">
      <p className="exercises-count">{prefix}{label}</p>
      {advancedCount > 0 && mode !== 'advancedOnly' && mode !== 'plain' && (
        <button type="button" className="plan-btn" onClick={() => onToggle(mode === 'classic')}>
          {mode === 'classic' ? T.show(advancedCount) : T.hide}
        </button>
      )}
    </div>
  );
}
