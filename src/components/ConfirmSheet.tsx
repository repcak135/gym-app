import { useSheetFocus } from '../hooks/useSheetFocus';
import { S } from '../i18n';
import './Sheet.css';

interface ConfirmSheetProps {
  title: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmSheet({ title, onConfirm, onCancel }: ConfirmSheetProps) {
  const sheet = useSheetFocus(onCancel);
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div ref={sheet} tabIndex={-1} role="dialog" aria-label={title} aria-modal="true" className="sheet">
        <div className="sheet__handle" aria-hidden="true" />
        <div className="confirm-sheet__body">
          <p className="confirm-sheet__title">{title}</p>
          <div className="confirm-sheet__actions">
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--danger" onClick={onConfirm}>
              {S.settings.delete}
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
