import { expect, it, vi } from 'vitest';
import { loadEnglishContent, loadPolishInstructions } from './exercises';

const offline = vi.hoisted(() => ({ value: true }));
vi.mock('./instructions-pl.json', () => ({
  get default() {
    if (offline.value) throw new Error('offline');
    return { a: ['OK'] };
  },
}));
vi.mock('./content-en.json', () => ({
  get default() {
    if (offline.value) throw new Error('offline');
    return { instructions: {}, tips: {} };
  },
}));

it('retries both instruction chunks after a failed load', async () => {
  for (const load of [loadPolishInstructions, loadEnglishContent]) {
    offline.value = true;
    await expect(load()).rejects.toThrow('offline');
    offline.value = false;
    await expect.soft(load()).resolves.toBeTruthy();
  }
});
