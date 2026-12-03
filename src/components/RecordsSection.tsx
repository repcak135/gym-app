import { S } from '../i18n';
import { useLiveQuery } from 'dexie-react-hooks';
import { Trophy } from 'lucide-react';
import { getExerciseRecords, getTimeDistanceRecords } from '../data/history';
import { formatDistance, formatDuration } from '../data/measure';
import { formatKg } from '../data/progression';
import { formatDay } from '../pages/planFormat';
import './RecordsSection.css';

/** Personal records of one exercise (warm-ups excluded). Renders nothing without history. */
export default function RecordsSection({ exerciseId }: { exerciseId: string }) {
  const rec = useLiveQuery(() => getExerciseRecords(exerciseId), [exerciseId]);
  const td = useLiveQuery(() => getTimeDistanceRecords(exerciseId), [exerciseId]);
  const extra = [
    ...(td?.longestTime ? [{ label: S.history.recordsSection.longest, value: formatDuration(td.longestTime.sec), at: td.longestTime.at }] : []),
    ...(td?.longestDistance
      ? [{ label: S.history.recordsSection.farthest, value: formatDistance(td.longestDistance.m, 'timeDistance'), at: td.longestDistance.at }]
      : []),
  ];
  if (!rec && extra.length === 0) return null;
  const tiles = [
    ...(rec ? [{ label: S.history.recordsSection.heaviestSet, value: `${formatKg(rec.heaviest.weight)} kg × ${rec.heaviest.reps}`, at: rec.heaviest.at }] : []),
    ...(rec
      ? [
          { label: S.history.recordsSection.estMax, value: `${formatKg(rec.e1rm.value)} kg`, at: rec.e1rm.at },
          { label: S.history.recordsSection.biggestVolume, value: `${formatKg(rec.volume.value)} kg`, at: rec.volume.at },
        ]
      : []),
    ...extra,
  ];
  return (
    <section className="detail-section records" aria-label={S.history.recordsSection.title}>
      <p className="detail-section-title">
        <Trophy size={14} aria-hidden="true" /> {S.history.recordsSection.title}
      </p>
      <div className="records__tiles">
        {tiles.map((t) => (
          <div key={t.label} className="records__tile">
            <span>{t.label}</span>
            <strong>{t.value}</strong>
            <small>{formatDay(t.at)}</small>
          </div>
        ))}
      </div>
      {rec && (
      <table className="records__table" aria-label={S.history.recordsSection.tableLabel}>
        <thead>
          <tr><th scope="col">{S.history.recordsSection.weight}</th><th scope="col">{S.history.recordsSection.mostReps}</th><th scope="col">{S.history.recordsSection.when}</th></tr>
        </thead>
        <tbody>
          {rec?.repsAtWeight.map((r) => (
            <tr key={r.weight}>
              <td>{formatKg(r.weight)} kg</td>
              <td>{r.reps}</td>
              <td>{formatDay(r.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      )}
    </section>
  );
}
