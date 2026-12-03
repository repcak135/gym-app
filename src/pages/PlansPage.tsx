import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, MoreHorizontal, Link2, ScanLine, LayoutTemplate } from 'lucide-react';

import { db } from '../data/db';
import { createPlan, renamePlan, copyPlan, setActivePlan } from '../data/plans';
import { removePlanUndoable } from '../data/undoable';
import { showUndo } from '../undo';
import SwipeRow from '../components/SwipeRow';
import type { Plan } from '../data/types';
import NameSheet from '../components/NameSheet';
import ScanQrSheet from '../components/ScanQrSheet';
import PasteLinkSheet from '../components/PasteLinkSheet';
import ConfirmSheet from '../components/ConfirmSheet';
import { S } from '../i18n';
import { formatDate, daysLabel } from './planFormat';
import '../components/Sheet.css';
import './ExercisesPage.css';
import './PlansPage.css';

type Modal =
  | { kind: 'new' }
  | { kind: 'paste' }
  | { kind: 'scan' }
  | { kind: 'options'; plan: Plan }
  | { kind: 'rename'; plan: Plan }
  | { kind: 'delete'; plan: Plan }
  | null;

export default function PlansPage() {
  const navigate = useNavigate();
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const [modal, setModal] = useState<Modal>(null);

  const activeId = settings?.activePlanId;

  const removePlan = async (plan: Plan) => {
    const restore = await removePlanUndoable(plan.id);
    showUndo(S.plans.list.removedPlan(plan.name), restore);
  };
  const sorted = plans ? [...plans].sort((a, b) => a.name.localeCompare(b.name, 'pl')) : [];

  return (
    <article>
      <div className="exercises-header">
        <h1>{S.plans.plansTitle}</h1>
        <button
          type="button"
          aria-label={S.plans.list.newPlan}
          className="exercises-add-btn"
          onClick={() => setModal({ kind: 'new' })}
        >
          <Plus size={22} aria-hidden="true" />
        </button>
      </div>

      {plans && sorted.length === 0 && (
        <div className="plans-empty">
          <p>{S.plans.list.none}</p>
          <button type="button" className="plan-btn plan-btn--primary" onClick={() => setModal({ kind: 'new' })}>
            {S.plans.list.create}
          </button>
        </div>
      )}

      <div className="plan-list list-in">
        {sorted.map((plan, i) => (
          <SwipeRow key={plan.id} label={plan.name} onDelete={() => removePlan(plan)} index={i}>
          <div className="plan-card">
            <Link to={`/plany/${plan.id}`} className="plan-card__link" aria-label={plan.name}>
              <span className="plan-card__name">
                {plan.name}
                {plan.id === activeId && <span className="badge-custom">{S.plans.active}</span>}
              </span>
              <span className="plan-card__meta">
                {S.plans.startLabel(formatDate(plan.startedAt))} · {daysLabel(plan.days.length)}
              </span>
            </Link>
            <button
              type="button"
              className="icon-btn"
              aria-label={S.plans.list.optionsFor(plan.name)}
              onClick={() => setModal({ kind: 'options', plan })}
            >
              <MoreHorizontal size={22} aria-hidden="true" />
            </button>
          </div>
          </SwipeRow>
        ))}
      </div>

      <button
        type="button"
        className="plan-btn plan-btn--block plans-from-link"
        onClick={() => navigate('/plany/szablony')}
      >
        <LayoutTemplate size={18} aria-hidden="true" />
        {S.plans.list.fromTemplate}
      </button>
      <button
        type="button"
        className="plan-btn plan-btn--block plans-from-link plans-from-link--next"
        onClick={() => setModal({ kind: 'paste' })}
      >
        <Link2 size={18} aria-hidden="true" />
        {S.plans.list.fromLink}
      </button>
      <button
        type="button"
        className="plan-btn plan-btn--block plans-from-link plans-from-link--next"
        onClick={() => setModal({ kind: 'scan' })}
      >
        <ScanLine size={18} aria-hidden="true" />
        {S.plans.list.scan}
      </button>

      {modal?.kind === 'scan' && <ScanQrSheet onClose={() => setModal(null)} />}

      {modal?.kind === 'paste' && (
        <PasteLinkSheet
          onCancel={() => setModal(null)}
          onOpen={(path) => {
            setModal(null);
            navigate(path);
          }}
        />
      )}

      {modal?.kind === 'new' && (
        <NameSheet
          title={S.plans.list.newPlan}
          onCancel={() => setModal(null)}
          onSave={async (name) => {
            const plan = await createPlan(name);
            setModal(null);
            navigate(`/plany/${plan.id}`);
          }}
        />
      )}

      {modal?.kind === 'options' && (
        <div
          className="sheet-backdrop"
          onClick={(e) => { if (e.target === e.currentTarget) setModal(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setModal(null); }}
        >
          <div role="dialog" aria-label={S.plans.list.options} aria-modal="true" className="sheet">
            <div className="sheet__handle" aria-hidden="true" />
            <p className="sheet__title">{modal.plan.name}</p>
            <div className="sheet__list">
              {modal.plan.id !== activeId && (
                <button
                  type="button"
                  className="sheet__option"
                  onClick={() => { void setActivePlan(modal.plan.id); setModal(null); }}
                >
                  {S.plans.setActive}
                </button>
              )}
              <button type="button" className="sheet__option" onClick={() => setModal({ kind: 'rename', plan: modal.plan })}>
                {S.plans.rename}
              </button>
              <button
                type="button"
                className="sheet__option"
                onClick={() => { void copyPlan(modal.plan.id); setModal(null); }}
              >
                {S.plans.list.copy}
              </button>
              <button
                type="button"
                className="sheet__option plan-option--danger"
                onClick={() => setModal({ kind: 'delete', plan: modal.plan })}
              >
                {S.plans.remove}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal?.kind === 'rename' && (
        <NameSheet
          title={S.plans.rename}
          initialValue={modal.plan.name}
          onCancel={() => setModal(null)}
          onSave={async (name) => {
            await renamePlan(modal.plan.id, name);
            setModal(null);
          }}
        />
      )}

      {modal?.kind === 'delete' && (
        <ConfirmSheet
          title={S.plans.list.deleteTitle}
          onCancel={() => setModal(null)}
          onConfirm={() => { void removePlan(modal.plan); setModal(null); }}
        />
      )}
    </article>
  );
}
