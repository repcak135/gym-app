import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ChevronDown, FileUp } from 'lucide-react';

import { db } from '../data/db';
import { S } from '../i18n';
import { seedExercises } from '../data/exercises';
import { AUTO_MIN, ImportFormatError, PRESELECT_MIN } from '../data/csvImport';
import { commitImport, prepareImport, type ImportChoice, type ImportPreview } from '../data/importHistory';
import { setsLabel, workoutsLabel } from '../data/plural';
import ExercisePicker from '../components/ExercisePicker';
import './PlansPage.css';
import './SettingsPage.css';
import './ImportPage.css';
import './PlanFromHistoryPage.css';

type Step =
  | { kind: 'pick'; error?: string }
  | { kind: 'loading' }
  | { kind: 'match'; preview: ImportPreview }
  | { kind: 'saving'; preview: ImportPreview }
  | { kind: 'done'; workouts: number; sets: number; created: number };


function initialChoices(p: ImportPreview): Record<string, ImportChoice> {
  return Object.fromEntries(
    p.names.map((n) => [
      n.sourceName,
      n.exerciseId && (n.how !== 'fuzzy' || n.score >= PRESELECT_MIN) ? n.exerciseId : 'custom',
    ]),
  );
}

export default function ImportPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ kind: 'pick' });
  const [choices, setChoices] = useState<Record<string, ImportChoice>>({});
  const [picking, setPicking] = useState<string | null>(null);
  const [showAuto, setShowAuto] = useState(false);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const nameOf = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e.name])), [exercises]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setStep({ kind: 'loading' });
    try {
      // On a fresh install the exercise database may still be loading; matching needs all of it.
      await seedExercises();
      const preview = await prepareImport(await file.text());
      setChoices(initialChoices(preview));
      setShowAuto(false);
      setStep({ kind: 'match', preview });
    } catch (e) {
      setStep({
        kind: 'pick',
        error: e instanceof ImportFormatError ? e.message : S.exercises.imp.readFailed,
      });
    }
  };

  const runImport = async (preview: ImportPreview) => {
    setStep({ kind: 'saving', preview });
    try {
      const res = await commitImport(preview, choices);
      setStep({ kind: 'done', ...res });
    } catch {
      setStep({ kind: 'pick', error: S.exercises.imp.importFailed });
    }
  };

  const back = (
    <button
      type="button"
      className="plan-back settings-back"
      aria-label={S.exercises.imp.back}
      onClick={() => navigate('/ustawienia')}
    >
      <ArrowLeft size={18} aria-hidden="true" />
      {S.exercises.imp.back}
    </button>
  );

  if (step.kind === 'pick' || step.kind === 'loading') {
    return (
      <article className="imp">
        {back}
        <h1>{S.exercises.imp.title}</h1>
        <p className="muted">
          {S.exercises.imp.intro1}
          {' '}
          {S.exercises.imp.intro2}
        </p>
        <p className="imp-howto-title">{S.exercises.imp.howToTitle}</p>
        <ul className="imp-notes imp-howto">
          {S.exercises.imp.howTo.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <ul className="imp-notes">
          <li>{S.exercises.imp.note1}</li>
          <li>{S.exercises.imp.note2}</li>
          <li>{S.exercises.imp.note3}</li>
        </ul>
        <label className={`plan-btn plan-btn--primary plan-btn--block imp-file${step.kind === 'loading' ? ' imp-file--busy' : ''}`}>
          <FileUp size={20} aria-hidden="true" />
          {step.kind === 'loading' ? S.exercises.imp.reading : S.exercises.imp.chooseFile}
          <input
            type="file"
            accept=".csv,text/csv,text/comma-separated-values,text/plain"
            aria-label={S.exercises.imp.fileLabel}
            disabled={step.kind === 'loading'}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void onFile(f);
            }}
          />
        </label>
        {step.kind === 'pick' && step.error && <p className="imp-error" role="alert">{step.error}</p>}
      </article>
    );
  }

  if (step.kind === 'done') {
    return (
      <article className="imp">
        <h1>{S.exercises.imp.doneTitle}</h1>
        <p className="imp-done" role="status">
          {S.exercises.imp.imported(workoutsLabel(step.workouts), setsLabel(step.sets))}
          {step.created > 0 && S.exercises.imp.createdOwn(step.created)}
        </p>
        <section className="pfh-card pfh-card__cta" aria-labelledby="imp-plan-cta">
          <h2 id="imp-plan-cta" className="settings-group__title">{S.exercises.imp.planCtaTitle}</h2>
          <p className="muted">{S.exercises.imp.planCtaText}</p>
          <Link to="/ustawienia/plan-z-historii" className="plan-btn plan-btn--block">{S.exercises.imp.planCtaButton}</Link>
        </section>
        <Link to="/historia" className="plan-btn plan-btn--primary plan-btn--block">{S.exercises.imp.showHistory}</Link>
        <button type="button" className="plan-btn plan-btn--block imp-again" onClick={() => setStep({ kind: 'pick' })}>
          {S.exercises.imp.importAnother}
        </button>
      </article>
    );
  }

  const { preview } = step;
  const saving = step.kind === 'saving';

  if (preview.newWorkouts === 0) {
    return (
      <article className="imp">
        {back}
        <h1>{S.exercises.imp.haveAllTitle}</h1>
        <p className="imp-summary" role="status">
          {preview.existingWorkouts === 1
            ? S.exercises.imp.haveOne
            : S.exercises.imp.haveAll(workoutsLabel(preview.existingWorkouts))}
          {preview.skipped > 0 && S.exercises.imp.skippedRows(preview.skipped)}
        </p>
        <div className="imp-footer">
          <Link to="/ustawienia/plan-z-historii" className="plan-btn plan-btn--primary plan-btn--block">
            {S.exercises.imp.planCtaButton}
          </Link>
          <Link to="/ustawienia" className="plan-btn plan-btn--block">{S.exercises.imp.backToSettings}</Link>
          <button type="button" className="plan-btn plan-btn--block" onClick={() => setStep({ kind: 'pick' })}>
            {S.exercises.imp.pickOther}
          </button>
        </div>
      </article>
    );
  }

  const review = preview.names.filter((n) => n.how === 'none' || (n.how === 'fuzzy' && n.score < AUTO_MIN));
  const auto = preview.names.filter((n) => n.how === 'fuzzy' && n.score >= AUTO_MIN);
  const known = preview.names.length - review.length - auto.length;

  const row = (n: ImportPreview['names'][number]) => {
    const choice = choices[n.sourceName];
    const custom = choice === 'custom';
    return (
      <li key={n.sourceName} className="imp-row" aria-label={n.sourceName}>
        <div className="imp-row__src">
          <strong>{n.sourceName}</strong>
          <span className="muted">{setsLabel(n.sets)}</span>
        </div>
        <div className={`imp-row__choice${custom ? ' imp-row__choice--custom' : ''}`}>
          <span aria-hidden="true">→ </span>
          {custom ? S.exercises.imp.newOwn : (nameOf.get(choice) ?? '…')}
        </div>
        {custom && n.exerciseId && (
          <div className="imp-row__suggest muted">{S.exercises.imp.suggestion(nameOf.get(n.exerciseId) ?? '…')}</div>
        )}
        <div className="imp-row__actions">
          <button type="button" className="plan-btn" disabled={saving} onClick={() => setPicking(n.sourceName)}>
            {S.exercises.imp.change}
          </button>
          {custom ? (
            n.exerciseId && (
              <button
                type="button"
                className="plan-btn"
                disabled={saving}
                onClick={() => setChoices((c) => ({ ...c, [n.sourceName]: n.exerciseId! }))}
              >
                {S.exercises.imp.useSuggestion}
              </button>
            )
          ) : (
            <button
              type="button"
              className="plan-btn"
              disabled={saving}
              onClick={() => setChoices((c) => ({ ...c, [n.sourceName]: 'custom' }))}
            >
              {S.exercises.imp.asOwn}
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <article className="imp">
      {back}
      <h1>{S.exercises.imp.matchTitle}</h1>
      <p className="imp-summary" role="status">
        {S.exercises.imp.summary(workoutsLabel(preview.newWorkouts), setsLabel(preview.sets))}
        {preview.existingWorkouts > 0 && S.exercises.imp.alreadyInApp(workoutsLabel(preview.existingWorkouts))}
        {preview.skipped > 0 && S.exercises.imp.skippedRows(preview.skipped)}
      </p>

      {preview.newWorkouts > 0 && (
        <>
          {known > 0 && (
            <p className="muted imp-known">
              {S.exercises.imp.known(known)}
            </p>
          )}

          {review.length > 0 && (
            <section aria-labelledby="imp-review">
              <h2 id="imp-review" className="settings-group__title">{S.exercises.imp.reviewTitle(review.length)}</h2>
              <p className="muted imp-hint">
                {S.exercises.imp.reviewHint}
              </p>
              <ul className="imp-list">{review.map(row)}</ul>
            </section>
          )}

          {auto.length > 0 && (
            <section aria-labelledby="imp-auto">
              <h2 id="imp-auto" className="settings-group__title">
                <button
                  type="button"
                  className="imp-toggle"
                  aria-expanded={showAuto}
                  onClick={() => setShowAuto((s) => !s)}
                >
                  {S.exercises.imp.autoTitle(auto.length)}
                  <ChevronDown size={16} aria-hidden="true" className={showAuto ? 'imp-toggle__open' : ''} />
                </button>
              </h2>
              {showAuto && <ul className="imp-list">{auto.map(row)}</ul>}
            </section>
          )}
        </>
      )}

      <div className="imp-footer">
        {preview.newWorkouts > 0 ? (
          <button
            type="button"
            className="plan-btn plan-btn--primary plan-btn--block"
            disabled={saving}
            onClick={() => void runImport(preview)}
          >
            {saving ? S.exercises.imp.importing : S.exercises.imp.importButton(workoutsLabel(preview.newWorkouts))}
          </button>
        ) : (
          <button type="button" className="plan-btn plan-btn--block" onClick={() => setStep({ kind: 'pick' })}>
            {S.exercises.imp.pickOther}
          </button>
        )}
      </div>

      {picking && (
        <ExercisePicker
          title={S.exercises.imp.pickExercise}
          existingIds={[]}
          single
          onDone={(ids) => {
            if (ids[0]) setChoices((c) => ({ ...c, [picking]: ids[0] }));
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </article>
  );
}
