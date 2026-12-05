// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nodeD1 } from './d1-node';
import { handle, type Env } from './index';
import { MONTH_PUSH_PER_RUN, monthPushText, runMonthPush, summaryMonth, type SendFn } from './monthPush';
import type { Vapid } from './webpush';

const ORIGIN = 'https://repcak135.github.io';
const ID = 'b'.repeat(32);
const SUB = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'BPUB', auth: 'AUTH' } };
const VAPID = {} as Vapid;
// 1 Dec 2026 17:05 UTC = 18:05 in Warsaw (winter time, UTC+1).
const DUE = Date.UTC(2026, 11, 1, 17, 5);

let env: Env;
let db: D1Database;
let deviceSub: unknown;

beforeEach(() => {
  db = nodeD1(new URL('../migrations/', import.meta.url));
  deviceSub = SUB;
  const ns = {
    idFromName: (n: string) => n,
    get: () => ({
      fetch: vi.fn(async (url: string) => {
        const op = new URL(url).pathname;
        if (op === '/sub') return deviceSub ? Response.json(deviceSub) : new Response(null, { status: 404 });
        return new Response(null, { status: 204 });
      }),
    }),
  };
  env = { DEVICE: ns, DB: db, ADMIN_TOKEN: 'admin-token-0123456789', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '{}', VAPID_SUBJECT: '' } as unknown as Env;
});

const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = { Origin: ORIGIN }) =>
  new Request(`https://w.example${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const rows = async () => (await db.prepare('SELECT * FROM month_push ORDER BY id').all<Record<string, unknown>>()).results;
const optIn = (id = ID, lang = 'pl') => handle(req('POST', '/month-push', { id, on: true, lang }), env, DUE);

describe('summaryMonth (Europe/Warsaw)', () => {
  it('is due on the 1st from 18:00 Warsaw time, in winter and in summer', () => {
    expect(summaryMonth(Date.UTC(2026, 11, 1, 16, 59))).toEqual({ month: '2026-11', due: false }); // 17:59 CET
    expect(summaryMonth(Date.UTC(2026, 11, 1, 17, 0))).toEqual({ month: '2026-11', due: true }); // 18:00 CET
    expect(summaryMonth(Date.UTC(2027, 6, 1, 16, 0))).toEqual({ month: '2027-06', due: true }); // 18:00 CEST
    expect(summaryMonth(Date.UTC(2027, 6, 1, 15, 59)).due).toBe(false);
    expect(summaryMonth(Date.UTC(2026, 11, 2, 17, 0)).due).toBe(false);
  });

  it('January sends the December summary of the year before', () => {
    expect(summaryMonth(Date.UTC(2027, 0, 1, 17, 30))).toEqual({ month: '2026-12', due: true });
  });

  it('uses Warsaw dates around midnight UTC', () => {
    // 30 Nov 23:30 UTC is already 1 Dec 00:30 in Warsaw: December, but not 18:00 yet.
    expect(summaryMonth(Date.UTC(2026, 10, 30, 23, 30))).toEqual({ month: '2026-11', due: false });
  });

  it('text in Polish and English, opening the detail of that month', () => {
    expect(monthPushText('2026-11', 'pl')).toMatchObject({ title: 'Twój listopad w skrócie czeka 🍌', url: '#/statystyki/miesiac/2026-11', tag: 'month' });
    expect(monthPushText('2026-11', 'en').title).toBe('Your November recap is waiting 🍌');
  });
});

describe('POST /month-push', () => {
  it('copies the subscription from the device; only endpoint, keys and language are stored', async () => {
    expect((await optIn(ID, 'en')).status).toBe(204);
    expect(await rows()).toEqual([{ id: ID, endpoint: SUB.endpoint, p256dh: 'BPUB', auth: 'AUTH', lang: 'en', created_at: DUE, last_month: null }]);
    expect((await optIn(ID, 'xx')).status).toBe(204);
    expect((await rows())[0].lang).toBe('pl');
  });

  it('opt-out and DELETE /subscribe remove the row', async () => {
    await optIn();
    expect((await handle(req('POST', '/month-push', { id: ID, on: false }), env, DUE)).status).toBe(204);
    expect(await rows()).toEqual([]);
    await optIn();
    await handle(req('DELETE', '/subscribe', { id: ID }), env, DUE);
    expect(await rows()).toEqual([]);
  });

  it('a rotated subscription updates the row', async () => {
    await optIn();
    const fresh = { endpoint: 'https://fcm.googleapis.com/fcm/send/new', keys: { p256dh: 'P2', auth: 'A2' } };
    await handle(req('POST', '/subscribe', { id: ID, subscription: fresh }), env, DUE);
    expect((await rows())[0]).toMatchObject({ endpoint: fresh.endpoint, p256dh: 'P2', auth: 'A2' });
  });

  it('refuses an unknown device, a bad id and other origins', async () => {
    deviceSub = null;
    expect((await optIn()).status).toBe(404);
    expect((await handle(req('POST', '/month-push', { id: 'nope', on: true }), env, DUE)).status).toBe(400);
    expect((await handle(req('POST', '/month-push', { id: ID, on: true }, { Origin: 'https://evil.example' }), env, DUE)).status).toBe(403);
    expect(await rows()).toEqual([]);
  });
});

describe('runMonthPush', () => {
  const ok: SendFn = async () => new Response(null, { status: 201 });

  it('sends once per month, removes gone subscriptions, retries other failures', async () => {
    const ids = ['1', '2', '3'].map((c) => c.repeat(32));
    for (const id of ids) await optIn(id);
    const sent: object[] = [];
    const send: SendFn = async (sub, payload, _v, opts) => {
      sent.push({ sub: sub.endpoint, payload, opts });
      return new Response(null, { status: sent.length === 2 ? 410 : sent.length === 3 ? 500 : 201 });
    };
    const r = await runMonthPush(db, VAPID, DUE, { send });
    expect(r).toEqual({ month: '2026-11', due: true, waiting: 3, sent: 1, removed: 1, failed: 1 });
    expect(sent[0]).toMatchObject({ payload: { title: 'Twój listopad w skrócie czeka 🍌' }, opts: { ttl: 86400, urgency: 'normal' } });
    expect((await rows()).map((x) => x.last_month)).toEqual(['2026-11', null]);
    // The next hourly run: only the failed one again.
    const again = await runMonthPush(db, VAPID, DUE + 3600_000, { send: ok });
    expect(again).toMatchObject({ waiting: 1, sent: 1 });
    expect((await runMonthPush(db, VAPID, DUE + 7200_000, { send: ok })).sent).toBe(0);
  });

  it('sends nothing before 18:00 on the 1st or on other days', async () => {
    await optIn();
    const send = vi.fn(ok);
    await runMonthPush(db, VAPID, Date.UTC(2026, 11, 1, 12), { send });
    await runMonthPush(db, VAPID, Date.UTC(2026, 11, 5, 17), { send });
    expect(send).not.toHaveBeenCalled();
  });

  it(`sends at most ${MONTH_PUSH_PER_RUN} per run (free plan subrequests)`, async () => {
    for (let i = 0; i < MONTH_PUSH_PER_RUN + 5; i++) await optIn(i.toString(16).padStart(32, '0'));
    const send = vi.fn(ok);
    expect((await runMonthPush(db, VAPID, DUE, { send })).sent).toBe(MONTH_PUSH_PER_RUN);
    expect((await runMonthPush(db, VAPID, DUE + 3600_000, { send })).sent).toBe(5);
  });

  it('admin: dry run counts, a test send goes to one phone and does not mark it', async () => {
    await optIn();
    const admin = (body: unknown, token = 'admin-token-0123456789') =>
      handle(req('POST', '/admin/month-push', body, { Authorization: `Bearer ${token}` }), env, Date.UTC(2026, 11, 5, 12));
    expect((await admin({ dry: true }, 'wrong')).status).toBe(401);
    expect(await (await admin({ dry: true })).json()).toEqual({ month: '2026-11', due: false, waiting: 1, sent: 0, removed: 0, failed: 0 });
    expect((await admin({ id: 'nope' })).status).toBe(400);
    const send = vi.fn(ok);
    expect(await runMonthPush(db, VAPID, Date.UTC(2026, 11, 5, 12), { only: ID, send })).toMatchObject({ sent: 1 });
    expect(send).toHaveBeenCalledOnce();
    expect((await rows())[0].last_month).toBeNull();
  });
});
