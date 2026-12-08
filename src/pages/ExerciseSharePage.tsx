import { useMemo } from 'react';
import { decodeParam } from '../data/routeParam';
import { Link, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft } from 'lucide-react';

import { db } from '../data/db';
import { S } from '../i18n';
import { MAX_SHARED_EXERCISES, encodeExercises, exercisesShareUrl } from '../data/exerciseShare';
import ShareLinkPanel from '../components/ShareLinkPanel';
import './PlansPage.css';
import './PlanSharePage.css';

/** Share one custom exercise (/cwiczenia/:id/wyslij) or all of them (/cwiczenia/wyslij). */
export default function ExerciseSharePage() {
  const { id } = useParams<{ id: string }>();
  const exerciseId = id ? decodeParam(id) : null;
  const list = useLiveQuery(async () => {
    if (exerciseId) {
      const ex = await db.exercises.get(exerciseId);
      return ex?.custom ? [ex] : [];
    }
    return (await db.exercises.filter((e) => e.custom).toArray()).sort((a, b) =>
      a.name.localeCompare(b.name, 'pl'),
    );
  }, [exerciseId]);

  const shown = useMemo(() => (list ?? []).slice(0, MAX_SHARED_EXERCISES), [list]);
  const url = useMemo(() => (shown.length > 0 ? exercisesShareUrl(encodeExercises(shown)) : ''), [shown]);

  const backTo = exerciseId ? `/cwiczenia/${encodeURIComponent(exerciseId)}` : '/cwiczenia?t=moje';

  if (list === undefined) return <article><p className="plan-muted">{S.exercises.share.loading}</p></article>;
  if (list.length === 0) {
    return (
      <article>
        <p>{exerciseId ? S.exercises.share.notFoundOne : S.exercises.share.noneYet}</p>
        <Link to="/cwiczenia" className="plan-btn">{S.exercises.share.backToExercises}</Link>
      </article>
    );
  }

  const title = exerciseId ? shown[0].name : S.exercises.share.myExercises;

  return (
    <article className="pshare">
      <Link to={backTo} className="plan-back" aria-label={S.exercises.share.back}>
        <ArrowLeft size={18} aria-hidden="true" />
        {exerciseId ? title : S.exercises.share.exercises}
      </Link>
      <h1>{exerciseId ? S.exercises.share.sendOne : S.exercises.share.sendAll}</h1>
      <p className="plan-muted">
        {S.exercises.share.how1}
        {' '}
        {S.exercises.share.how2}
      </p>
      {!exerciseId && (
        <p className="plan-muted">
          {S.exercises.share.count(shown.length)}
          {list.length > shown.length && S.exercises.share.limited(MAX_SHARED_EXERCISES, list.length)}
        </p>
      )}

      <ShareLinkPanel
        url={url}
        shareTitle={title}
        shareText={S.exercises.share.shareText(title)}
        qrLabel={S.exercises.share.qrLabel}
        tooLongText={S.exercises.share.tooLong}
        linkLabel={S.exercises.share.linkLabel}
      />
    </article>
  );
}
