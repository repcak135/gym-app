// Monthly summary push (0.9.34): on the 1st of the month at 18:00 Europe/Warsaw every opted-in phone
// gets "Twój <miesiąc> w skrócie czeka 🍌". The server holds no workout data, so the text is generic;
// the phone computes the numbers when the notification opens #/statystyki/miesiac/YYYY-MM.
import { sendPush, type PushSub, type Vapid } from './webpush';

/** Free plan: at most 50 subrequests per invocation, so one cron run sends at most this many. */
export const MONTH_PUSH_PER_RUN = 40;
/** Local hour (Europe/Warsaw) from which the 1st-of-month runs send. */
export const MONTH_PUSH_HOUR = 18;
/** Push service keeps an undelivered summary for a day (a phone that is off still gets it). */
const TTL_SEC = 24 * 3600;

const MONTHS: Record<'pl' | 'en', string[]> = {
  pl: ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

export type Lang = 'pl' | 'en';
export const asLang = (v: unknown): Lang => (v === 'en' ? 'en' : 'pl');

/** Date and hour in Warsaw (the friends live there; DST handled by Intl). */
export function warsawNow(now: number): { year: number; month: number; day: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(now));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') };
}

/** The month the summary is about ("YYYY-MM", the one before the Warsaw month of `now`) and whether it is time to send. */
export function summaryMonth(now: number): { month: string; due: boolean } {
  const w = warsawNow(now);
  const y = w.month === 1 ? w.year - 1 : w.year;
  const m = w.month === 1 ? 12 : w.month - 1;
  return { month: `${y}-${String(m).padStart(2, '0')}`, due: w.day === 1 && w.hour >= MONTH_PUSH_HOUR };
}

export function monthPushText(month: string, lang: Lang): { title: string; body: string; url: string; tag: string } {
  const name = MONTHS[lang][Number(month.slice(5, 7)) - 1];
  const url = `#/statystyki/miesiac/${month}`;
  return lang === 'en'
    ? { title: `Your ${name} recap is waiting 🍌`, body: 'Workouts, volume and records from last month.', url, tag: 'month' }
    : { title: `Twój ${name} w skrócie czeka 🍌`, body: 'Treningi, objętość i rekordy z zeszłego miesiąca.', url, tag: 'month' };
}

/** Opt in: upsert that writes only when something changed (free tier: writes are the scarce part). */
export async function saveMonthPush(db: D1Database, id: string, sub: PushSub, lang: Lang, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO month_push (id, endpoint, p256dh, auth, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang
       WHERE endpoint <> excluded.endpoint OR p256dh <> excluded.p256dh OR auth <> excluded.auth OR lang <> excluded.lang`,
    )
    .bind(id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, lang, now)
    .run();
}

/** The browser rotated the subscription (pushsubscriptionchange): update a row that exists. */
export async function refreshMonthPush(db: D1Database, id: string, sub: PushSub): Promise<void> {
  await db
    .prepare('UPDATE month_push SET endpoint = ?, p256dh = ?, auth = ? WHERE id = ? AND (endpoint <> ? OR p256dh <> ? OR auth <> ?)')
    .bind(sub.endpoint, sub.keys.p256dh, sub.keys.auth, id, sub.endpoint, sub.keys.p256dh, sub.keys.auth)
    .run();
}

export async function forgetMonthPush(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM month_push WHERE id = ?').bind(id).run();
}

type Row = { id: string; endpoint: string; p256dh: string; auth: string; lang: string };
export type SendFn = (sub: PushSub, payload: object, vapid: Vapid, opts: { ttl: number; urgency: string }) => Promise<Response>;
export type MonthRun = { month: string; due: boolean; waiting: number; sent: number; removed: number; failed: number };

/**
 * One cron run. `only` (admin test) sends to that one phone now, whatever the date, and does not
 * mark it as sent; `dry` only counts. Gone subscriptions (404/410) are deleted.
 */
export async function runMonthPush(
  db: D1Database,
  vapid: Vapid,
  now: number,
  opts: { dry?: boolean; only?: string; send?: SendFn } = {},
): Promise<MonthRun> {
  const { month, due } = summaryMonth(now);
  const waitingRow = await db
    .prepare('SELECT COUNT(*) AS n FROM month_push WHERE last_month IS NULL OR last_month <> ?')
    .bind(month)
    .first<{ n: number }>();
  const out: MonthRun = { month, due, waiting: waitingRow?.n ?? 0, sent: 0, removed: 0, failed: 0 };
  if (opts.dry || (!due && !opts.only)) return out;
  const rows = opts.only
    ? (await db.prepare('SELECT id, endpoint, p256dh, auth, lang FROM month_push WHERE id = ?').bind(opts.only).all<Row>()).results
    : (
        await db
          .prepare('SELECT id, endpoint, p256dh, auth, lang FROM month_push WHERE last_month IS NULL OR last_month <> ? LIMIT ?')
          .bind(month, MONTH_PUSH_PER_RUN)
          .all<Row>()
      ).results;
  const send = opts.send ?? sendPush;
  const sentIds: string[] = [];
  const goneIds: string[] = [];
  for (const r of rows) {
    try {
      const res = await send({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, monthPushText(month, asLang(r.lang)), vapid, { ttl: TTL_SEC, urgency: 'normal' });
      if (res.status === 404 || res.status === 410) goneIds.push(r.id);
      else if (res.ok) sentIds.push(r.id);
      else {
        out.failed++;
        console.log(JSON.stringify({ monthPush: 'failed', status: res.status }));
      }
    } catch (e) {
      out.failed++;
      console.log(JSON.stringify({ monthPush: 'error', message: String(e) }));
    }
  }
  const stmts = [
    ...goneIds.map((id) => db.prepare('DELETE FROM month_push WHERE id = ?').bind(id)),
    ...(opts.only ? [] : sentIds.map((id) => db.prepare('UPDATE month_push SET last_month = ? WHERE id = ?').bind(month, id))),
  ];
  if (stmts.length) await db.batch(stmts);
  out.sent = sentIds.length;
  out.removed = goneIds.length;
  return out;
}
