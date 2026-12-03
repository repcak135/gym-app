import { useState } from 'react';
import { routePayload } from '../data/payloadRouter';
import { S } from '../i18n';
import './Sheet.css';
import '../pages/PlanSharePage.css';

/** Paste a shared plan or exercises link (iPhone: links open in Safari, not in the installed app). */
export default function PasteLinkSheet({
  onOpen,
  onCancel,
}: {
  /** Gets the in-app route, e.g. `/plan?d=…` or `/cwiczenia/import?d=…`. */
  onOpen: (path: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const routed = routePayload(text);
    if (routed.kind === 'unknown') {
      return setError(S.plans.paste.notOurs);
    }
    onOpen(routed.path);
  };

  return (
    <div
      className="sheet-backdrop sheet-backdrop--top"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }}
    >
      <div role="dialog" aria-label={S.plans.paste.title} aria-modal="true" className="sheet">
        <form className="confirm-sheet__body" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <p className="confirm-sheet__title">{S.plans.paste.title}</p>
          <label className="name-sheet__label">
            {S.plans.paste.linkLabel}
            <textarea
              className="paste-sheet__input"
              value={text}
              autoFocus
              placeholder={S.plans.paste.placeholder}
              onChange={(e) => { setText(e.target.value); setError(null); }}
            />
          </label>
          {error && <p className="name-sheet__error" role="alert">{error}</p>}
          <div className="confirm-sheet__actions">
            <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary">
              {S.plans.paste.show}
            </button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onCancel}>
              {S.plans.paste.cancel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
