import { X } from 'lucide-react';
import { S } from '../../i18n';
import '../Sheet.css';
import './DifficultySheet.css';
import './ProgressionHelpSheet.css';

export default function ProgressionHelpSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={S.workout.help.title} aria-modal="true" className="sheet sheet--split diff-sheet help-sheet">
        <div className="sheet__header">
          <button type="button" className="diff-sheet__close" aria-label={S.workout.help.close} onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
          <div className="diff-sheet__head">
            <h2 className="diff-sheet__title">{S.workout.help.title}</h2>
          </div>
        </div>
        <div className="sheet__body help-sheet__body">
          <p>{S.workout.help.p1}</p>
          <p>{S.workout.help.p2}</p>
          <p>{S.workout.help.p3}</p>
          <p>{S.workout.help.p4}</p>
          <p>{S.workout.help.pHeavy}</p>
          <p>{S.workout.help.pToday}</p>
          <p>{S.workout.help.pBodyweight}</p>
          <p>{S.workout.help.pFirst}</p>
          <p className="help-sheet__example-title">{S.workout.help.exampleTitle}</p>
          <ul className="help-sheet__example">
            <li>{S.workout.help.example1}</li>
            <li>{S.workout.help.example2}</li>
            <li>{S.workout.help.example3}</li>
          </ul>
          <p>{S.workout.help.p5}</p>
          <p>{S.workout.help.p6}</p>
          <p>{S.workout.help.p7}</p>
        </div>
      </div>
    </div>
  );
}
