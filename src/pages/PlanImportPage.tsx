import { exercisesReady } from '../data/exercises';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ArrowLeft } from 'lucide-react';

import {
  decodePlan,
  extractPayload,
  importSharedPlan,
  resolveExercises,
  type ExerciseStatus,
  type SharedPlan,
} from '../data/planShare';
import { formatReps, formatRest } from '../data/plans';
import { S } from '../i18n';
import './PlansPage.css';
import './PlanSharePage.css';

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

function itemText(it: { sets: number; warmupSets: number; repsMin: number; repsMax: number; restSec: number }): string {
  const warm = it.warmupSets > 0 ? S.plans.imp.warmShort(it.warmupSets) : '';
  return `${it.sets} × ${formatReps(it)}${warm} · ${S.plans.imp.rest(formatRest(it.restSec))}`;
}

export default function PlanImportPage() {
  const { search } = useLocation();
  const navigate = useNavigate();
  // Read the raw value: URLSearchParams would turn the '+' of the lz-string alphabet into spaces.
  const data = extractPayload(search) ?? '';

  const decoded = useMemo((): { plan: SharedPlan } | { error: string } => {
    try {
      return { plan: decodePlan(data) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [data]);

  const [statuses, setStatuses] = useState<Map<string, { status: ExerciseStatus }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!('plan' in decoded)) return;
    let alive = true;
    setStatuses(null);
    setError(null);
    void exercisesReady().then(() => resolveExercises(decoded.plan))
      .then((m) => { if (alive) setStatuses(m); })
      .catch(() => { if (alive) setError(S.plans.catalogueFailed); });
    return () => {
      alive = false;
    };
  }, [decoded]);

  if ('error' in decoded) {
    return (
      <article>
        <h1>{S.plans.imp.friendPlan}</h1>
        <p className="pimport__error" role="alert">
          {S.plans.imp.broken}
        </p>
        <Link to="/plany" className="plan-btn">{S.plans.imp.goToPlans}</Link>
      </article>
    );
  }

  const plan = decoded.plan;
  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = await importSharedPlan(plan);
      navigate(`/plany/${created.id}`, { replace: true });
    } catch (e) {
      setError(S.plans.imp.addFailed((e as Error).message));
      setBusy(false);
    }
  };

  const newCount = statuses ? [...statuses.values()].filter((s) => s.status !== 'known').length : 0;

  return (
    <article>
      <Link to="/plany" className="plan-back" aria-label={S.plans.backToPlans}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.plans.plansTitle}
      </Link>
      <p className="plan-muted">{S.plans.imp.friendPlan}</p>
      <h1>{plan.name}</h1>
      <p className="plan-muted">
        {plan.days.length === 0 ? S.plans.imp.noDays : S.plans.imp.daysCount(plan.days.length)}
        {newCount > 0 && S.plans.imp.newExercises(newCount)}
      </p>

      {!isStandalone() && (
        <p className="pimport__note">
          {S.plans.imp.iphoneNote}
        </p>
      )}

      {plan.days.map((day, di) => (
        <section key={di} className="pimport__day" aria-label={day.name}>
          <h2>{day.name}</h2>
          {day.items.length === 0 ? (
            <p className="plan-muted">{S.plans.imp.noExercises}</p>
          ) : (
            <ul className="pimport__list">
              {day.items.map((it, ii) => {
                const st = statuses?.get(it.exercise.id)?.status;
                return (
                  <li key={ii} className="pimport__item">
                    <span className="pimport__name">{it.exercise.name}</span>
                    {st === 'new-custom' && <span className="pimport__badge">{S.plans.imp.newExercise}</span>}
                    {st === 'unknown' && <span className="pimport__badge">{S.plans.imp.unknownExercise}</span>}
                    <span className="pimport__meta">
                      {itemText(it)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}

      {error && <p className="pimport__error" role="alert">{error}</p>}
      <button
        type="button"
        className="plan-btn plan-btn--primary plan-btn--block pimport__add"
        disabled={busy}
        onClick={() => void add()}
      >
        {busy ? S.plans.imp.adding : S.plans.imp.add}
      </button>
    </article>
  );
}
