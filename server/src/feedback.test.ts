// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { nodeD1 } from './d1-node';
import { handle, type Env } from './index';
import { KEEP_ITEMS, MAX_IMAGE_BYTES, MAX_MEDIA_BYTES, PER_DAY, PER_IP_HOUR, UPLOAD_WINDOW_MS } from './feedback';

const ORIGIN = 'https://repcak135.github.io';
const TOKEN = 'errors-token-0123456789';

class FakeR2 {
  objects = new Map<string, Uint8Array>();
  async put(key: string, data: ArrayBuffer) {
    this.objects.set(key, new Uint8Array(data));
  }
  async get(key: string) {
    const d = this.objects.get(key);
    return d ? { body: d } : null;
  }
  async delete(keys: string | string[]) {
    for (const k of Array.isArray(keys) ? keys : [keys]) this.objects.delete(k);
  }
}

let env: Env;
let r2: FakeR2;
let now: number;
beforeEach(() => {
  r2 = new FakeR2();
  env = { DB: nodeD1(new URL('../migrations/', import.meta.url)), BACKUPS: r2, ERRORS_TOKEN: TOKEN } as unknown as Env;
  now = Date.UTC(2026, 11, 8, 12);
});

const ITEM = { kind: 'bug', text: 'Lista skacze\nprzy przeciąganiu', contact: 'Ola', version: '0.9.39', device: 'Android 14, Chrome 131', lang: 'pl', screen: '#/trening' };

const post = (body: unknown, ip = '1.1.1.1', origin: string | null = ORIGIN) =>
  handle(
    new Request('https://w.example/feedback', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': ip, ...(origin ? { Origin: origin } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
    now,
  );
const send = async (body: unknown = ITEM, ip = '1.1.1.1') => {
  const r = await post(body, ip);
  expect(r.status).toBe(200);
  return ((await r.json()) as { id: string }).id;
};
const upload = (id: string, type: string, size: number, length: string | null = String(size)) =>
  handle(
    new Request(`https://w.example/feedback/${id}/file`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': type, ...(length === null ? {} : { 'Content-Length': length }) },
      body: new Uint8Array(size).fill(7),
    }),
    env,
    now,
  );
const admin = (path: string, method = 'GET', token = TOKEN) =>
  handle(new Request(`https://w.example${path}`, { method, headers: { Authorization: `Bearer ${token}` } }), env, now);
const list = async (limit = 20) => (await (await admin(`/feedback?limit=${limit}`)).json()) as { id: string; text: string; files: { n: number; kind: string; size: number; ext: string }[] }[];

describe('feedback (0.9.39)', () => {
  it('stores the text and metadata; files follow; the admin lists, downloads and deletes', async () => {
    const id = await send({ ...ITEM, ip: 'x', extra: 1 });
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect((await upload(id, 'image/jpeg', 1000)).status).toBe(204);
    expect((await upload(id, 'video/mp4', 5000)).status).toBe(204);
    const [item] = await list();
    expect(item).toMatchObject({ id, receivedAt: now, kind: 'bug', text: ITEM.text, contact: 'Ola', version: '0.9.39', device: ITEM.device, lang: 'pl', screen: '#/trening' });
    expect(item).not.toHaveProperty('ip');
    expect(item.files).toEqual([
      { n: 1, kind: 'image', contentType: 'image/jpeg', size: 1000, ext: 'jpg' },
      { n: 2, kind: 'video', contentType: 'video/mp4', size: 5000, ext: 'mp4' },
    ]);
    expect([...r2.objects.keys()]).toEqual([`feedback/${id}/1.jpg`, `feedback/${id}/2.mp4`]);
    const file = await admin(`/feedback/${id}/file/2`);
    expect(file.status).toBe(200);
    expect((await file.arrayBuffer()).byteLength).toBe(5000);
    expect((await admin('/feedback', 'GET', 'wrong')).status).toBe(401);
    expect((await admin(`/feedback/${id}`, 'DELETE')).status).toBe(204);
    expect(await list()).toEqual([]);
    expect(r2.objects.size).toBe(0);
  });

  it('refuses other origins, empty text, bad JSON and big bodies', async () => {
    expect((await post(ITEM, '1.1.1.1', 'https://evil.example')).status).toBe(403);
    expect((await post({ ...ITEM, text: '   ' })).status).toBe(400);
    expect((await post('nope')).status).toBe(400);
    expect((await post({ ...ITEM, text: 'x'.repeat(20_000) })).status).toBe(413);
    const id = await send({ text: 'x'.repeat(2100), kind: 'weird' });
    const [item] = await list();
    expect(item.id).toBe(id);
    expect(item.text).toHaveLength(2000);
    expect(item).toMatchObject({ kind: 'other', contact: '' });
  });

  it('files: max 3 pictures + 1 recording, size caps, known types, only within an hour of the text', async () => {
    const id = await send();
    for (let i = 0; i < 3; i++) expect((await upload(id, 'image/jpeg', 100)).status).toBe(204);
    expect((await upload(id, 'image/png', 100)).status).toBe(409);
    expect((await upload(id, 'video/webm', 100)).status).toBe(204);
    expect((await upload(id, 'video/quicktime', 100)).status).toBe(409);
    const id2 = await send(ITEM, '2.2.2.2');
    expect((await upload(id2, 'application/pdf', 100)).status).toBe(400);
    expect((await upload(id2, 'image/jpeg', MAX_IMAGE_BYTES + 1)).status).toBe(413);
    expect((await upload('0'.repeat(32), 'image/jpeg', 100)).status).toBe(404);
    now += UPLOAD_WINDOW_MS + 1;
    expect((await upload(id2, 'image/jpeg', 100)).status).toBe(404);
  });

  it('parallel uploads cannot pass the cap or overwrite each other (slot reserved in one INSERT)', async () => {
    const id = await send();
    const res = await Promise.all(Array.from({ length: 6 }, () => upload(id, 'image/jpeg', 100)));
    expect(res.map((r) => r.status).sort()).toEqual([204, 204, 204, 409, 409, 409]);
    const [item] = await list();
    expect(item.files.map((f) => f.n)).toEqual([1, 2, 3]);
    expect([...r2.objects.keys()].sort()).toEqual([1, 2, 3].map((n) => `feedback/${id}/${n}.jpg`));
  });

  it('checks length, id and window before reading; a body bigger than announced is cut off', async () => {
    const id = await send();
    expect((await upload(id, 'image/jpeg', 100, null)).status).toBe(411);
    expect((await upload(id, 'image/jpeg', MAX_IMAGE_BYTES + 10, '100')).status).toBe(413);
    expect((await upload(id, 'image/gif', 100)).status).toBe(400);
    expect(r2.objects.size).toBe(0);
    now += UPLOAD_WINDOW_MS + 1;
    expect((await upload(id, 'video/mp4', 100)).status).toBe(404);
  });

  it('limits per IP per hour and per day for everyone', async () => {
    for (let i = 0; i < PER_IP_HOUR; i++) await send();
    expect((await post(ITEM)).status).toBe(429);
    now += 3600_001;
    await send();
    for (let i = 0; i < PER_DAY; i++) await post(ITEM, `9.9.${i >> 8}.${i & 255}`);
    expect((await post(ITEM, '8.8.8.8')).status).toBe(429);
  });

  it('parallel requests from one IP cannot pass the hourly limit together', async () => {
    const res = await Promise.all(Array.from({ length: 12 }, () => post(ITEM)));
    expect(res.filter((r) => r.status === 200).length).toBe(PER_IP_HOUR);
    expect(res.filter((r) => r.status === 429).length).toBe(12 - PER_IP_HOUR);
  });

  it('keeps the newest 300, nothing older than 180 days (R2 files deleted too)', async () => {
    const old = await send({ ...ITEM, text: 'old' });
    await upload(old, 'image/jpeg', 10);
    now += 181 * 24 * 3600_000;
    await send({ ...ITEM, text: 'new' }, '3.3.3.3');
    expect((await list()).map((i) => i.text)).toEqual(['new']);
    expect(r2.objects.size).toBe(0);
    for (let i = 0; i < KEEP_ITEMS + 2; i++) {
      now += 15 * 60_000; // stays under the daily cap
      await post({ ...ITEM, text: `n${i}` }, `5.5.${i >> 8}.${i & 255}`);
    }
    const all = await list(1000);
    expect(all).toHaveLength(KEEP_ITEMS);
    expect(all[0].text).toBe(`n${KEEP_ITEMS + 1}`);
  });

  it('over 2 GB of media the oldest files go first (their text stays)', async () => {
    const a = await send({ ...ITEM, text: 'a' });
    await upload(a, 'video/mp4', 1000);
    now += 1000;
    const b = await send({ ...ITEM, text: 'b' }, '4.4.4.4');
    // Pretend b's recording is huge without allocating it: write the row directly.
    await env.DB.prepare('INSERT INTO feedback_files (feedback_id, n, object_key, kind, content_type, size, received_at) VALUES (?, 1, ?, ?, ?, ?, ?)')
      .bind(b, `feedback/${b}/1.mp4`, 'video', 'video/mp4', MAX_MEDIA_BYTES, now)
      .run();
    r2.objects.set(`feedback/${b}/1.mp4`, new Uint8Array(1));
    now += 1000;
    const c = await send({ ...ITEM, text: 'c' }, '6.6.6.6');
    expect(c).toBeTruthy();
    const items = await list();
    expect(items.map((i) => i.text)).toEqual(['c', 'b', 'a']);
    expect(items.find((i) => i.id === a)!.files).toEqual([]);
    expect(items.find((i) => i.id === b)!.files).toHaveLength(1);
    expect(r2.objects.has(`feedback/${a}/1.mp4`)).toBe(false);
  });
});

it('hides expired feedback and direct downloads', async () => {
  const id = await send();
  await upload(id, 'image/jpeg', 8);
  now += 181 * 86400_000;
  expect.soft(await list()).toEqual([]);
  expect((await admin('/feedback/' + id + '/file/1')).status).toBe(404);
});

it('cron survives bad push credentials and retries failed R2 deletes', async () => {
  const worker = (await import('./index')).default;
  const id = await send();
  await upload(id, 'image/jpeg', 8);
  await env.DB.prepare("INSERT INTO import_samples (received_at, version, kind, app, sample) VALUES (?, '', 'csv', '', 'x')").bind(now).run();
  let pruned = false;
  env.ERRORS = { idFromName: () => 'log', get: () => ({ fetch: async () => {
    pruned = true;
    return new Response(null, { status: 204 });
  } }) } as unknown as Env['ERRORS'];
  const run = async () => {
    const tasks: Promise<unknown>[] = [];
    worker.scheduled({ scheduledTime: Date.UTC(2027, 6, 1, 16), cron: '0 16-19 1 * *' } as ScheduledController, env,
      { waitUntil: (p: Promise<unknown>) => tasks.push(p) } as unknown as ExecutionContext);
    await Promise.allSettled(tasks);
  };
  const remove = r2.delete.bind(r2);
  r2.delete = async () => { throw new Error('offline'); };
  await run();
  expect(await list()).toHaveLength(1);
  expect(pruned).toBe(true);
  expect(await env.DB.prepare('SELECT id FROM import_samples').first()).toBeNull();
  r2.delete = remove;
  await run();
  expect(r2.objects.size).toBe(0);
  expect(await list()).toEqual([]);
});

it('a failed log cleanup leaves the monthly push running and later runs skip cleanup', async () => {
  const worker = (await import('./index')).default;
  env.VAPID_PRIVATE_KEY = '{}';
  for (const hour of [16, 17]) {
    const tasks: Promise<unknown>[] = [];
    worker.scheduled({ scheduledTime: Date.UTC(2027, 6, 1, hour) } as ScheduledController, env,
      { waitUntil: (p: Promise<unknown>) => tasks.push(p) } as unknown as ExecutionContext);
    const results = await Promise.allSettled(tasks);
    expect(results[0].status).toBe('fulfilled');
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(hour === 16 ? 1 : 0);
    if (hour === 17) expect(results).toHaveLength(1);
  }
});
