import { useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft } from 'lucide-react';

import { db } from '../data/db';
import { encodePlan, shareUrl } from '../data/planShare';
import type { Exercise } from '../data/types';
import ShareLinkPanel from '../components/ShareLinkPanel';
import { S } from '../i18n';
import './PlansPage.css';
import './PlanSharePage.css';

export default function PlanSharePage() {
  const { planId = '' } = useParams<{ planId: string }>();
  const data = useLiveQuery(async () => {
    const plan = await db.plans.get(planId);
    if (!plan) return null;
    const ids = [...new Set(plan.days.flatMap((d) => d.items.map((it) => it.exerciseId)))];
    const list = await db.exercises.bulkGet(ids);
    const exercises = new Map<string, Exercise>();
    for (const e of list) if (e) exercises.set(e.id, e);
    return { plan, exercises };
  }, [planId]);

  const url = useMemo(() => (data ? shareUrl(encodePlan(data.plan, data.exercises)) : ''), [data]);

  if (data === undefined) return <article><p className="plan-muted">{S.plans.loading}</p></article>;
  if (data === null) {
    return (
      <article>
        <p>{S.plans.planNotFound}</p>
        <Link to="/plany" className="plan-btn">{S.plans.backToPlans}</Link>
      </article>
    );
  }

  const { plan } = data;

  return (
    <article className="pshare">
      <Link to={`/plany/${plan.id}`} className="plan-back" aria-label={S.plans.backToPlan}>
        <ArrowLeft size={18} aria-hidden="true" />
        {plan.name}
      </Link>
      <h1>{S.plans.share.title}</h1>
      <p className="plan-muted">
        {S.plans.share.intro}
      </p>

      {plan.days.length === 0 && <p className="plan-muted">{S.plans.share.noDays}</p>}

      <ShareLinkPanel
        url={url}
        shareTitle={plan.name}
        shareText={S.plans.share.shareText(plan.name)}
        qrLabel={S.plans.share.qrLabel}
        tooLongText={S.plans.share.tooLong}
        linkLabel={S.plans.share.linkLabel}
      />
    </article>
  );
}
