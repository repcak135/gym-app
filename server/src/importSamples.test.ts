// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { nodeD1 } from './d1-node';
import { handle, type Env } from './index';
import { KEEP_SAMPLES, MAX_SAMPLE_CHARS, SAMPLES_PER_DAY, SAMPLES_PER_IP_HOUR } from './importSamples';

const ORIGIN = 'https://repcak135.github.io';
let env: Env;
let now: number;
beforeEach(() => {
  env = { DB: nodeD1(new URL('../migrations/', import.meta.url)), ERRORS_TOKEN: 'errors-token-0123456789' } as unknown as Env;
  now = Date.UTC(2026, 11, 5, 12);
});

const post = (body: unknown, ip = '1.1.1.1', origin: string | null = ORIGIN) =>
  handle(
    new Request('https://w.example/import-samples', {
      method: 'POST',
      headers: { 'CF-Connecting-IP': ip, ...(origin ? { Origin: origin } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
    now,
  );
const read = (token = 'errors-token-0123456789', limit = 20) =>
  handle(new Request(`https://w.example/import-samples?limit=${limit}`, { headers: { Authorization: `Bearer ${token}` } }), env, now);
const SAMPLE = 'Data;Ćwiczenie;Kg;Powt\n2026-12-01;Przysiad;100;5\n';

describe('import samples (0.9.32)', () => {
  it('stores a sample from the app and the admin reads it back; nothing else is kept', async () => {
    const r = await post({ version: '0.9.32', kind: 'xlsx', app: 'FitApp\nX', sample: SAMPLE, nick: 'Ola', extra: 1 });
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const list = await (await read()).json();
    expect(list).toEqual([{ id: 1, receivedAt: now, version: '0.9.32', kind: 'xlsx', app: 'FitApp X', sample: SAMPLE }]);
    expect((await read('wrong')).status).toBe(401);
  });

  it('refuses other origins, empty or oversized samples and bad JSON', async () => {
    expect((await post({ sample: SAMPLE }, '1.1.1.1', 'https://evil.example')).status).toBe(403);
    expect((await post({ sample: '  ' })).status).toBe(400);
    expect((await post({ sample: 'x'.repeat(MAX_SAMPLE_CHARS + 1) })).status).toBe(400);
    expect((await post('not json')).status).toBe(400);
    expect((await post({ sample: 'x'.repeat(70_000) })).status).toBe(413);
    expect((await post({ sample: 'x'.repeat(MAX_SAMPLE_CHARS) })).status).toBe(204);
  });

  it('limits per IP per hour and per day for everyone', async () => {
    for (let i = 0; i < SAMPLES_PER_IP_HOUR; i++) expect((await post({ sample: SAMPLE })).status).toBe(204);
    expect((await post({ sample: SAMPLE })).status).toBe(429);
    now += 3600_001;
    expect((await post({ sample: SAMPLE })).status).toBe(204);
    for (let i = 0; i < SAMPLES_PER_DAY; i++) await post({ sample: SAMPLE }, `9.9.9.${i}`);
    expect((await post({ sample: SAMPLE }, '8.8.8.8')).status).toBe(429);
  });

  it('parallel requests from one IP cannot pass the hourly limit together', async () => {
    const res = await Promise.all(Array.from({ length: 12 }, () => post({ sample: SAMPLE })));
    expect(res.filter((r) => r.status === 204).length).toBe(SAMPLES_PER_IP_HOUR);
  });

  it('keeps the newest 200 and nothing older than 90 days', async () => {
    await post({ sample: 'old' }, '2.2.2.2');
    now += 91 * 24 * 3600_000;
    await post({ sample: 'new' }, '3.3.3.3');
    expect((await (await read()).json()).map((s: { sample: string }) => s.sample)).toEqual(['new']);
    for (let i = 0; i < KEEP_SAMPLES + 5; i++) {
      now += 3600_000; // stays under the daily cap
      await post({ sample: `s${i}` }, `4.4.${i}.1`);
    }
    const all = await (await read(undefined, 500)).json();
    expect(all).toHaveLength(KEEP_SAMPLES);
    expect(all[0].sample).toBe(`s${KEEP_SAMPLES + 4}`);
  });
});

it('hides expired samples without writes', async () => {
  await post({ sample: SAMPLE });
  now += 91 * 86400_000;
  expect(await (await read()).json()).toEqual([]);
});
