import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Weight } from 'lucide-react';
import { S } from '../i18n';
import { db } from '../data/db';
import { latestWeight, saveWeightForDay } from '../data/body';
import { formatKg, parseWeight } from '../data/progression';
import { dayKey } from '../data/motivation';
import './Sheet.css';

/** Small chip on Start: the last body weight ("Wpisz wagę" when none); a tap opens a one-field sheet (0.9.31). */
export default function QuickWeight() {
  const last = useLiveQuery(async () => latestWeight(await db.body.toArray()) ?? null, []);
  const [open, setOpen] = useState(false);
  if (last === undefined) return null;
  const label = last === null ? S.history.start.weightEnter : `${formatKg(last)} kg`;
  return (
    <>
      <button type="button" className="start-weight" aria-label={`${S.history.start.weightAria}: ${label}`} onClick={() => setOpen(true)}>
        <Weight size={16} aria-hidden="true" />
        {label}
      </button>
      {open && <WeightSheet initial={last} onClose={() => setOpen(false)} />}
    </>
  );
}

function WeightSheet({ initial, onClose }: { initial: number | null; onClose: () => void }) {
  const [text, setText] = useState(initial === null ? '' : formatKg(initial));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const kg = parseWeight(text);
    if (kg === null || kg < 20 || kg > 400) return setError(S.history.start.weightInvalid);
    setBusy(true);
    try {
      await saveWeightForDay(dayKey(Date.now()), kg);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : S.history.start.weightInvalid);
      setBusy(false);
    }
  };
  return (
    <div
      className="sheet-backdrop sheet-backdrop--top"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div role="dialog" aria-label={S.history.start.weightTitle} aria-modal="true" className="sheet">
        <form className="confirm-sheet__body" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <p className="confirm-sheet__title">{S.history.start.weightTitle}</p>
          <label className="name-sheet__label">
            {S.history.start.weightLabel}
            <input
              className="name-sheet__input"
              inputMode="decimal"
              value={text}
              autoFocus
              onFocus={(e) => e.target.select()}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="start-weight__hint">{S.history.start.weightHint}</p>
          {error && <p className="name-sheet__error" role="alert">{error}</p>}
          <div className="confirm-sheet__actions">
            <button type="submit" className="confirm-sheet__btn confirm-sheet__btn--primary" disabled={busy}>{S.settings.save}</button>
            <button type="button" className="confirm-sheet__btn confirm-sheet__btn--cancel" onClick={onClose}>{S.settings.cancel}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
