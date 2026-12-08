import { useToday } from '../hooks/useNow';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, FileSpreadsheet } from 'lucide-react';

import { S } from '../i18n';
import {
  buildReport,
  loadReportInput,
  reportFileName,
  reportRange,
  type ReportData,
  type ReportPeriod,
} from '../data/report';
import { shareFile } from '../data/shareFile';
import { isFinished } from '../data/workouts';
import { workoutsLabel } from '../data/plural';
import Segmented from '../components/stats/Segmented';
import './PlansPage.css';
import './StatsPage.css';
import './BackupPage.css';
import './ReportPage.css';

const PERIODS: { key: ReportPeriod; label: string }[] = [
  { key: 'week', label: S.history.reportPage.periodWeek },
  { key: 'month', label: S.history.reportPage.periodMonth },
  { key: 'year', label: S.history.reportPage.periodYear },
  { key: 'all', label: S.history.reportPage.periodAll },
  { key: 'custom', label: S.history.reportPage.periodCustom },
];

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function plDate(s: string): string {
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'ready'; file: File }
  | { kind: 'done'; result: 'shared' | 'downloaded' }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string };

export default function ReportPage() {
  const input = useLiveQuery(() => loadReportInput(), []);
  const now = useToday();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [from, setFrom] = useState(() => {
    const d = new Date(now);
    return ymd(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [to, setTo] = useState(() => ymd(new Date(now)));
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const firstAt = useMemo(() => {
    if (!input) return undefined;
    let min: number | undefined;
    for (const w of input.workouts) if (isFinished(w) && (min === undefined || w.startedAt < min)) min = w.startedAt;
    return min;
  }, [input]);

  const computed = useMemo((): { data: ReportData } | { error: string } | null => {
    if (!input) return null;
    try {
      const range = reportRange(period, now, firstAt, period === 'custom' ? { from, to } : undefined);
      return { data: buildReport(input, range) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [input, period, now, firstAt, from, to]);

  const send = async (file: File) => {
    const result = await shareFile(file);
    if (result === 'needs-tap') return setStatus({ kind: 'ready', file });
    if (result === 'cancelled') return setStatus({ kind: 'cancelled' });
    setStatus({ kind: 'done', result });
  };

  const create = async () => {
    if (!computed || !('data' in computed)) return;
    if (status.kind === 'ready') return void send(status.file).catch(fail);
    setStatus({ kind: 'busy' });
    try {
      const { reportBlob } = await import('../data/reportXlsx');
      const blob = await reportBlob(computed.data);
      const file = new File([blob], reportFileName(computed.data), { type: blob.type });
      await send(file);
    } catch (e) {
      fail(e);
    }
  };

  function fail(e: unknown) {
    setStatus({ kind: 'error', message: S.history.reportPage.failed((e as Error).message) });
  }

  const changePeriod = (p: ReportPeriod) => {
    setPeriod(p);
    setStatus({ kind: 'idle' });
  };

  return (
    <article className="stats report">
      <Link to="/statystyki" className="plan-back" aria-label={S.history.reportPage.backToStats}>
        <ArrowLeft size={18} aria-hidden="true" />
        {S.history.reportPage.stats}
      </Link>
      <h1>{S.history.reportPage.title}</h1>
      <p className="plan-muted">
        {S.history.reportPage.intro}
      </p>

      <Segmented label={S.history.reportPage.periodLabel} options={PERIODS} value={period} onChange={changePeriod} />

      {period === 'custom' && (
        <div className="report-dates">
          <label>
            {S.history.reportPage.from}
            <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setStatus({ kind: 'idle' }); }} />
          </label>
          <label>
            {S.history.reportPage.to}
            <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setStatus({ kind: 'idle' }); }} />
          </label>
        </div>
      )}

      {computed === null && <p className="plan-muted">{S.history.reportPage.loading}</p>}
      {computed && 'error' in computed && (
        <p className="report-error" role="alert">{computed.error}</p>
      )}
      {computed && 'data' in computed && (
        <div className="report-card" role="group" aria-label={S.history.reportPage.rangeLabel}>
          <p className="report-card__range">
            {plDate(computed.data.from)} – {plDate(computed.data.to)}
          </p>
          <p className="plan-muted">
            {S.history.reportPage.summary(workoutsLabel(computed.data.summary.workouts), computed.data.summary.workingSets, computed.data.body.length)}
          </p>
        </div>
      )}

      <button
        type="button"
        className="plan-btn plan-btn--primary plan-btn--block report-btn"
        disabled={!computed || !('data' in computed) || status.kind === 'busy'}
        onClick={() => void create()}
      >
        <FileSpreadsheet size={18} aria-hidden="true" />
        {status.kind === 'busy'
          ? S.history.reportPage.busy
          : status.kind === 'ready'
            ? S.history.reportPage.ready
            : S.history.reportPage.create}
      </button>

      {status.kind === 'done' && (
        <p className="bk-ok" role="status">
          {status.result === 'shared' ? S.history.reportPage.shared : S.history.reportPage.downloaded}
        </p>
      )}
      {status.kind === 'cancelled' && <p className="bk-hint" role="status">{S.history.reportPage.cancelled}</p>}
      {status.kind === 'error' && <p className="report-error" role="alert">{status.message}</p>}

      <p className="bk-hint">
        {S.history.reportPage.hint}
      </p>
    </article>
  );
}
