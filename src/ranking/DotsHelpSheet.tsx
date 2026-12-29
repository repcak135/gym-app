import { X } from 'lucide-react';
import { dots } from '../data/dots';
import { S } from '../i18n';
import '../components/Sheet.css';
import '../components/workout/DifficultySheet.css';
import '../components/workout/ProgressionHelpSheet.css';

/** Example in the sheet: 100 kg at 80 kg body weight (man), computed with the real formula. */
export const EXAMPLE_POINTS = dots(100, 80, 'm');
const fmt = (v: number) => v.toFixed(1).replace('.', S.history.dates.decimal);

/** Ranking › Ławka (DOTS) › "i": how the points are counted, in plain Polish. */
export default function DotsHelpSheet({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={S.data.dotsHelp.title} aria-modal="true" className="sheet sheet--split diff-sheet help-sheet">
        <div className="sheet__header">
          <button type="button" className="diff-sheet__close" aria-label={S.data.dotsHelp.close} onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
          <div className="diff-sheet__head">
            <h2 className="diff-sheet__title">{S.data.dotsHelp.title}</h2>
          </div>
        </div>
        <div className="sheet__body help-sheet__body">
          <p>{S.data.dotsHelp.p1}</p>
          <p>
            {S.data.dotsHelp.p2}
          </p>
          <p>{S.data.dotsHelp.p3}</p>
          <p>{S.data.dotsHelp.p4}</p>
          <p className="help-sheet__example-title">{S.data.dotsHelp.exampleTitle}</p>
          <ul className="help-sheet__example">
            <li>{S.data.dotsHelp.example(fmt(EXAMPLE_POINTS))}</li>
          </ul>
          <p>{S.data.dotsHelp.p5}</p>
        </div>
      </div>
    </div>
  );
}
