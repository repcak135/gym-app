import { DeviceCore, type DeviceEnv, type StorageLike } from './device';
import { isId, MAX_BODY, newId, ORIGINS, parseSchedule, parseSubscription } from './validate';
import { ErrorLogCore, MAX_REPORTS, parseReport, type ListStorage } from './errors';
import { rankRoute, type RankEnv } from './accounts';
import { cloudAdminRoute, cloudRoute } from './cloud';
import { addSample, listSamples, pruneSamples, MAX_SAMPLE_BODY } from './importSamples';
import { addFeedback, addFile, canUpload, fileKey, fileType, listFeedback, pruneFeedback, MAX_FEEDBACK_BODY, removeItem } from './feedback';
import { asLang, forgetMonthPush, refreshMonthPush, runMonthPush, saveMonthPush } from './monthPush';
import type { PushSub, Vapid } from './webpush';

export interface Env extends DeviceEnv, RankEnv {
  DEVICE: DurableObjectNamespace;
  ERRORS: DurableObjectNamespace;
  /** Secret (wrangler secret put ERRORS_TOKEN): reading crash reports needs it. */
  ERRORS_TOKEN?: string;
}

/** Durable Object bound in wrangler.toml: one instance ("log") holds the crash reports. */
export class ErrorLog {
  private core: ErrorLogCore;
  constructor(state: DurableObjectState) {
    this.core = new ErrorLogCore(state.storage as unknown as ListStorage);
  }
  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/prune' && req.method === 'POST') {
      await this.core.prune(MAX_REPORTS);
      return new Response(null, { status: 204 });
    }
    if (url.pathname === '/list') return Response.json(await this.core.list(Number(url.searchParams.get('limit') ?? 100)));
    const { ip, report } = (await req.json()) as { ip: string; report: Parameters<ErrorLogCore['add']>[0] };
    if (!this.core.allow(ip)) return new Response(null, { status: 429 });
    await this.core.add(report);
    return new Response(null, { status: 204 });
  }
}

function sameSecret(a: string, b: string): boolean {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** CLI only: GET /errors with "Authorization: Bearer <ERRORS_TOKEN>". */
async function readErrors(req: Request, env: Env): Promise<Response> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!env.ERRORS_TOKEN || !sameSecret(token, env.ERRORS_TOKEN)) return new Response('unauthorized', { status: 401 });
  const limit = new URL(req.url).searchParams.get('limit') ?? '100';
  const log = env.ERRORS.get(env.ERRORS.idFromName('log'));
  return log.fetch(`https://log/list?limit=${encodeURIComponent(limit)}`);
}

/** Reads the body but stops as soon as it is bigger than `cap` (null = too big). */
async function readCapped(req: Request, cap: number): Promise<ArrayBuffer | null> {
  if (!req.body) return new ArrayBuffer(0);
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out.buffer;
}

/** GET /feedback?limit, GET /feedback/<id>/file/<n>, DELETE /feedback/<id>: Bearer ERRORS_TOKEN, no Origin. */
async function feedbackAdmin(req: Request, env: Env, pathname: string, now: number): Promise<Response | null> {
  if (req.method !== 'GET' && req.method !== 'DELETE') return null;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!env.ERRORS_TOKEN || !sameSecret(token, env.ERRORS_TOKEN)) return new Response('unauthorized', { status: 401 });
  if (req.method === 'GET' && pathname === '/feedback') {
    return Response.json(await listFeedback(env.DB, Number(new URL(req.url).searchParams.get('limit') ?? 20), now));
  }
  const file = /^\/feedback\/([0-9a-f]{32})\/file\/(\d+)$/.exec(pathname);
  if (req.method === 'GET' && file) {
    const key = await fileKey(env.DB, file[1], Number(file[2]), now);
    const obj = key ? await env.BACKUPS.get(key) : null;
    if (!obj) return new Response(null, { status: 404 });
    return new Response(obj.body as BodyInit, { headers: { 'Content-Type': 'application/octet-stream' } });
  }
  const item = /^\/feedback\/([0-9a-f]{32})$/.exec(pathname);
  if (req.method === 'DELETE' && item) return new Response(null, { status: (await removeItem(env.DB, env.BACKUPS, item[1])) ? 204 : 404 });
  return new Response(null, { status: 404 });
}

/** Durable Object bound in wrangler.toml: one per device id. */
export class Device {
  private core: DeviceCore;
  constructor(state: DurableObjectState, env: Env) {
    this.core = new DeviceCore(state.storage as unknown as StorageLike, env);
  }
  async fetch(req: Request): Promise<Response> {
    return this.core.handle(new URL(req.url).pathname, (await req.json()) as Record<string, unknown>);
  }
  async alarm(): Promise<void> {
    return this.core.alarm();
  }
}

function cors(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Key-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const ROUTES = ['POST /subscribe', 'DELETE /subscribe', 'POST /schedule', 'POST /cancel', 'POST /errors', 'POST /month-push', 'POST /push-ack'];

const vapidOf = (env: Env): Vapid => ({ publicKey: env.VAPID_PUBLIC_KEY, privateJwk: JSON.parse(env.VAPID_PRIVATE_KEY), subject: env.VAPID_SUBJECT });

const RANK_PREFIXES = ['/account', '/scores', '/ranking'];

async function readJson(req: Request): Promise<Record<string, unknown> | number> {
  // The app sends JSON as text/plain: keepalive requests then need no CORS preflight.
  if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY) return 413;
  const text = await req.text();
  if (text.length > MAX_BODY) return 413;
  if (text === '' && req.method !== 'POST') return {};
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : 400;
  } catch {
    return 400;
  }
}

async function rank(req: Request, env: Env, now: number, headers: Record<string, string>): Promise<Response | null> {
  const url = new URL(req.url);
  const data = req.method === 'GET' ? {} : await readJson(req);
  if (typeof data === 'number') return new Response(null, { status: data, headers });
  const res = await rankRoute(
    { method: req.method, path: url.pathname, query: url.searchParams, body: data, auth: req.headers.get('Authorization'), ip: req.headers.get('CF-Connecting-IP') ?? 'unknown', now },
    env,
  );
  if (!res) return null;
  return res.body === undefined
    ? new Response(null, { status: res.status, headers })
    : new Response(JSON.stringify(res.body), { status: res.status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

export async function handle(req: Request, env: Env, now = Date.now()): Promise<Response> {
  const pathname = new URL(req.url).pathname;
  if (req.method === 'GET' && pathname === '/errors') return readErrors(req, env);
  if (req.method === 'GET' && pathname === '/import-samples') {
    // CLI only (server/read-import-samples.mjs), same token as the crash reports.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    if (!env.ERRORS_TOKEN || !sameSecret(token, env.ERRORS_TOKEN)) return new Response('unauthorized', { status: 401 });
    return Response.json(await listSamples(env.DB, Number(new URL(req.url).searchParams.get('limit') ?? 20), now));
  }
  if (pathname === '/feedback' || pathname.startsWith('/feedback/')) {
    // CLI only (server/read-feedback.mjs): list, download a file, delete an item. Same token as crash reports.
    const admin = await feedbackAdmin(req, env, pathname, now);
    if (admin) return admin;
  }
  // Admin scripts run from the computer (no Origin); the admin token protects them.
  if (pathname.startsWith('/admin/')) {
    if (req.method === 'POST' && pathname === '/admin/month-push') {
      // Dry run ({dry: true}) or a test send to one phone ({id}); never commit the token.
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      if (!env.ADMIN_TOKEN || !sameSecret(token, env.ADMIN_TOKEN)) return new Response('unauthorized', { status: 401 });
      const b = await readJson(req);
      if (typeof b === 'number') return new Response(null, { status: b });
      if (b.id !== undefined && !isId(b.id)) return new Response(null, { status: 400 });
      return Response.json(await runMonthPush(env.DB, vapidOf(env), now, { dry: b.dry === true, only: b.id as string | undefined }));
    }
    const cloud = await cloudAdminRoute(req, env, now);
    if (cloud) return cloud;
    return req.method === 'POST' ? ((await rank(req, env, now, {})) ?? new Response(null, { status: 404 })) : new Response(null, { status: 404 });
  }
  const origin = req.headers.get('Origin') ?? '';
  if (!ORIGINS.includes(origin)) return new Response('forbidden', { status: 403 });
  const h = cors(origin);
  const reply = (status: number, body?: object) =>
    new Response(body ? JSON.stringify(body) : null, { status, headers: body ? { ...h, 'Content-Type': 'application/json' } : h });
  if (req.method === 'OPTIONS') return reply(204);

  if (pathname === '/backup' || pathname.startsWith('/backup/') || pathname.startsWith('/stats/')) return (await cloudRoute(req, env, now, h)) ?? reply(404);
  if (RANK_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return (await rank(req, env, now, h)) ?? reply(404);

  const route = `${req.method} ${pathname}`;
  if (route === 'POST /import-samples') {
    // Bigger body than the other routes (a 20 KB sample), so it is read here.
    if (Number(req.headers.get('Content-Length') ?? 0) > MAX_SAMPLE_BODY) return reply(413);
    const text = await req.text();
    if (text.length > MAX_SAMPLE_BODY) return reply(413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400);
    return reply(await addSample(env.DB, body as Record<string, unknown>, req.headers.get('CF-Connecting-IP') ?? 'unknown', now));
  }
  if (route === 'POST /feedback') {
    if (Number(req.headers.get('Content-Length') ?? 0) > MAX_FEEDBACK_BODY) return reply(413);
    const text = await req.text();
    if (text.length > MAX_FEEDBACK_BODY) return reply(413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return reply(400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400);
    const r = await addFeedback(env.DB, env.BACKUPS, body as Record<string, unknown>, req.headers.get('CF-Connecting-IP') ?? 'unknown', now);
    return r.id ? reply(200, { id: r.id }) : reply(r.status);
  }
  const fileRoute = /^\/feedback\/([0-9a-f]{32})\/file$/.exec(pathname);
  if (req.method === 'POST' && fileRoute) {
    // One picture (≤ 600 KB) or one screen recording (≤ 15 MB) per request, raw bytes. Type, id and
    // upload window are checked before any byte is read; the body is read with a running cap.
    const type = fileType(req.headers.get('Content-Type') ?? '');
    if (!type) return reply(400);
    const len = Number(req.headers.get('Content-Length') ?? NaN);
    if (!Number.isFinite(len) || len <= 0) return reply(411);
    if (len > type.cap) return reply(413);
    if (!(await canUpload(env.DB, fileRoute[1], now))) return reply(404);
    const data = await readCapped(req, type.cap);
    if (!data) return reply(413);
    return reply(await addFile(env.DB, env.BACKUPS, fileRoute[1], req.headers.get('Content-Type') ?? '', data, now));
  }
  if (!ROUTES.includes(route)) return reply(404);

  const data = await readJson(req);
  if (typeof data === 'number') return reply(data);

  const call = async (id: string, op: string, payload: object = {}) => {
    const stub = env.DEVICE.get(env.DEVICE.idFromName(id));
    return (await stub.fetch(`https://device${op}`, { method: 'POST', body: JSON.stringify(payload) })).status;
  };

  if (route === 'POST /push-ack') {
    // Diagnostics only (Android lock-screen delay, 2026-12-08): logged for `wrangler tail`, nothing stored.
    const sentAt = Number(data.sentAt);
    const receivedAt = Number(data.receivedAt);
    if (!Number.isFinite(sentAt) || !Number.isFinite(receivedAt)) return reply(400);
    const ua = String(data.ua ?? '').slice(0, 120);
    console.log(JSON.stringify({ pushAck: true, phoneGotItAfterMs: receivedAt - sentAt, serverGotAckAfterMs: now - sentAt, ua }));
    return reply(204);
  }

  if (route === 'POST /errors') {
    const report = parseReport(data, now);
    if (!report) return reply(400);
    const log = env.ERRORS.get(env.ERRORS.idFromName('log'));
    const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
    return reply((await log.fetch('https://log/add', { method: 'POST', body: JSON.stringify({ ip, report }) })).status);
  }

  if (route === 'POST /subscribe') {
    const sub = parseSubscription(data.subscription);
    if (!sub) return reply(400);
    // A known id refreshes that device (pushsubscriptionchange); otherwise a new random id.
    const id = isId(data.id) ? data.id : newId();
    await call(id, '/subscribe', { sub });
    if (isId(data.id)) await refreshMonthPush(env.DB, id, sub);
    return reply(200, { id });
  }
  if (!isId(data.id)) return reply(400);
  if (route === 'DELETE /subscribe') {
    await forgetMonthPush(env.DB, data.id);
    return reply(await call(data.id, '/forget'));
  }
  if (route === 'POST /month-push') {
    // Monthly summary opt-in/out (0.9.34): the subscription is copied from this phone's Device.
    if (data.on !== true) {
      await forgetMonthPush(env.DB, data.id);
      return reply(204);
    }
    const stub = env.DEVICE.get(env.DEVICE.idFromName(data.id));
    const res = await stub.fetch('https://device/sub', { method: 'POST', body: '{}' });
    if (res.status !== 200) return reply(404);
    await saveMonthPush(env.DB, data.id, (await res.json()) as PushSub, asLang(data.lang), now);
    return reply(204);
  }
  // t = the phone's send time (0.9.43): a schedule that arrives after a newer cancel is ignored.
  const t = typeof data.t === 'number' && Number.isFinite(data.t) ? data.t : undefined;
  if (route === 'POST /cancel') return reply(await call(data.id, '/cancel', { t }));
  const pending = parseSchedule(data, now);
  if (!pending) return reply(400);
  return reply(await call(data.id, '/schedule', { pending, t }));
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
  scheduled: (c: ScheduledController, env: Env, ctx: ExecutionContext) => {
    const now = c.scheduledTime;
    const date = new Date(now);
    // 0.9.48: independent jobs, including synchronous failures reading VAPID keys.
    if (date.getUTCDate() === 1) {
      ctx.waitUntil((async () => {
        const monthPush = await runMonthPush(env.DB, vapidOf(env), now);
        console.log(JSON.stringify({ monthPush }));
      })());
    }
    // Only the first of the four monthly push runs also does maintenance.
    if (date.getUTCHours() !== 16) return;
    ctx.waitUntil(pruneFeedback(env.DB, env.BACKUPS, now));
    ctx.waitUntil(pruneSamples(env.DB, now));
    ctx.waitUntil((async () => {
      const log = env.ERRORS.get(env.ERRORS.idFromName('log'));
      const res = await log.fetch('https://log/prune', { method: 'POST' });
      if (!res.ok) throw new Error('Error log cleanup failed');
    })());
  },
};
