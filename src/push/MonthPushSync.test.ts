import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: { id: string; on: boolean; lang: string }[] = [];
let status = 204;
vi.mock('./client', () => ({
  setMonthPush: async (id: string, on: boolean, lang: string) => {
    calls.push({ id, on, lang });
    return new Response(null, { status });
  },
}));
const { MONTH_PUSH_KEY, syncMonthPush, wantedMonthPush } = await import('./MonthPushSync');

const ID = 'c'.repeat(32);

beforeEach(() => {
  calls.length = 0;
  status = 204;
  localStorage.removeItem(MONTH_PUSH_KEY);
});

describe('monthly summary push sync (0.9.34)', () => {
  it('on by default with the rest push, off when switched off or without push', () => {
    expect(wantedMonthPush({ restPush: true, pushId: ID }, 'pl')).toBe(`${ID}|pl`);
    expect(wantedMonthPush({ restPush: true, pushId: ID, monthPush: false }, 'pl')).toBeNull();
    expect(wantedMonthPush({ restPush: false }, 'pl')).toBeNull();
    expect(wantedMonthPush(undefined, 'pl')).toBeNull();
  });

  it('registers once, again after a language change, and retries after a failure', async () => {
    status = 500;
    await syncMonthPush({ restPush: true, pushId: ID }, 'pl');
    expect(localStorage.getItem(MONTH_PUSH_KEY)).toBeNull();
    status = 204;
    await syncMonthPush({ restPush: true, pushId: ID }, 'pl');
    await syncMonthPush({ restPush: true, pushId: ID }, 'pl');
    await syncMonthPush({ restPush: true, pushId: ID }, 'en');
    expect(calls).toEqual([
      { id: ID, on: true, lang: 'pl' },
      { id: ID, on: true, lang: 'pl' },
      { id: ID, on: true, lang: 'en' },
    ]);
  });

  it('switching it off tells the server; turning push off only forgets locally', async () => {
    await syncMonthPush({ restPush: true, pushId: ID }, 'pl');
    await syncMonthPush({ restPush: true, pushId: ID, monthPush: false }, 'pl');
    expect(calls.at(-1)).toEqual({ id: ID, on: false, lang: 'pl' });
    expect(localStorage.getItem(MONTH_PUSH_KEY)).toBeNull();
    await syncMonthPush({ restPush: true, pushId: ID }, 'pl');
    calls.length = 0;
    await syncMonthPush({ restPush: false }, 'pl');
    expect(calls).toEqual([]);
    expect(localStorage.getItem(MONTH_PUSH_KEY)).toBeNull();
  });
});
