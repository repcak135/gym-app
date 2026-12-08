import { useState } from 'react';
import { decodeParam } from '../data/routeParam';
import { useParams, useNavigate, Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Pencil, Send, Trash2 } from 'lucide-react';

import { db } from '../data/db';
import { S, getLang } from '../i18n';
import RecordsSection from '../components/RecordsSection';
import ExerciseHistorySection from '../components/ExerciseHistorySection';
import ConfirmSheet from '../components/ConfirmSheet';
import NoteEditor from '../components/NoteEditor';
import OtherNames from '../components/OtherNames';
import { ExerciseChips, ExerciseInstructions, ExercisePhotos, ExerciseTips } from '../components/ExerciseHowTo';
import { MEASURE_OPTIONS, measureOf } from '../data/measure';
import type { Exercise, Measure } from '../data/types';
import { removeCustomExerciseUndoable } from '../data/undoable';
import { showUndo } from '../undo';
import './ExerciseDetailPage.css';
import '../components/Sheet.css';

/** Built-in exercise: the choice is kept as measureOverride; picking the built-in default clears it. */
async function saveMeasure(exercise: Exercise, value: Measure): Promise<void> {
  if (value === (exercise.measure ?? 'reps')) {
    await db.exercises.update(exercise.id, { measureOverride: undefined });
  } else {
    await db.exercises.update(exercise.id, { measureOverride: value });
  }
}

export default function ExerciseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const exerciseId = decodeParam(id ?? '');

  const exercise = useLiveQuery(
    () => (exerciseId ? db.exercises.get(exerciseId) : undefined),
    [exerciseId],
  );
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState<string | null>(null);

  const handleDelete = async () => {
    setShowConfirm(false);
    const result = await removeCustomExerciseUndoable(exerciseId);
    if (result.ok) {
      showUndo(S.exercises.detail.removed(exercise?.name ?? ''), result.restore);
      navigate('/cwiczenia', { replace: true });
    } else {
      setDeleteReason(result.reason);
    }
  };

  // exercise === undefined means loading; null-ish means 404
  if (exercise === undefined) {
    return (
      <article>
        <p style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: 'var(--space-6)' }}>{S.exercises.detail.loading}</p>
      </article>
    );
  }

  if (!exercise) {
    return (
      <article>
        <div className="detail-not-found">
          <p>{S.exercises.detail.notFound}</p>
          <Link to="/cwiczenia" className="detail-btn detail-btn--edit">
            {S.exercises.detail.backToList}
          </Link>
        </div>
      </article>
    );
  }

  return (
    <article>
      {/* Back */}
      <Link to="/cwiczenia" className="detail-back" aria-label={S.exercises.detail.backAria}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.exercises.detail.back}
      </Link>

      {/* Title row */}
      <div className="detail-title-row">
        <h1>{exercise.name}</h1>
        {exercise.custom && <span className="badge-custom">{S.exercises.custom}</span>}
      </div>
      {getLang() === 'pl' && exercise.nameEn && <p className="detail-name-pl">{exercise.nameEn}</p>}

      <ExercisePhotos exercise={exercise} />
      <ExerciseChips exercise={exercise} />
      <ExerciseTips exerciseId={exercise.id} />

      <OtherNames exercise={exercise} />

      {!exercise.custom && (
        <section className="detail-section">
          <label className="detail-section-title" htmlFor="ex-measure">{S.exercises.detail.kind}</label>
          <select
            id="ex-measure"
            className="detail-select"
            value={measureOf(exercise)}
            onChange={(e) => void saveMeasure(exercise, e.target.value as Measure)}
          >
            {MEASURE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </section>
      )}

      <RecordsSection exerciseId={exercise.id} />

      <section className="detail-section" aria-label={S.exercises.detail.yourNote}>
        <p className="detail-section-title">{S.exercises.detail.yourNote}</p>
        <NoteEditor exerciseId={exercise.id} className="detail-note-textarea" />
      </section>

      <ExerciseHistorySection exerciseId={exercise.id} />

      <ExerciseInstructions exercise={exercise} />

      {/* Custom exercise actions */}
      {exercise.custom && (
        <div className="detail-actions">
          <Link
            to={`/cwiczenia/${encodeURIComponent(exercise.id)}/edytuj`}
            className="detail-btn detail-btn--edit"
          >
            <Pencil size={16} aria-hidden="true" />
            {S.exercises.detail.edit}
          </Link>
          <Link
            to={`/cwiczenia/${encodeURIComponent(exercise.id)}/wyslij`}
            className="detail-btn detail-btn--edit"
          >
            <Send size={16} aria-hidden="true" />
            {S.exercises.detail.send}
          </Link>
          <button
            type="button"
            className="detail-btn detail-btn--delete"
            onClick={() => { setDeleteReason(null); setShowConfirm(true); }}
          >
            <Trash2 size={16} aria-hidden="true" />
            {S.exercises.detail.remove}
          </button>
        </div>
      )}

      {/* Delete reason */}
      {deleteReason && (
        <p className="detail-delete-reason" role="alert">{deleteReason}</p>
      )}

      {/* Confirm delete sheet */}
      {showConfirm && (
        <ConfirmSheet
          title={S.exercises.detail.confirmRemove}
          onConfirm={() => void handleDelete()}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </article>
  );
}
