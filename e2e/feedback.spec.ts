import { test, expect, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PNG = readFileSync('public/pwa-512x512.png');
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const ID = 'a'.repeat(32);

type Seen = { body?: Record<string, unknown>; files: { type: string; size: number }[] };

async function fakeServer(page: Page): Promise<Seen> {
  const seen: Seen = { files: [] };
  // Only the Worker (the app's own module /src/feedback/... must not be caught).
  await page.route(/workers\.dev\/feedback/, async (route: Route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.url().endsWith('/feedback')) {
      seen.body = JSON.parse(req.postData() ?? '{}');
      return route.fulfill({ status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ID }) });
    }
    seen.files.push({ type: req.headers()['content-type'], size: req.postDataBuffer()?.length ?? 0 });
    return route.fulfill({ status: 204, headers: CORS });
  });
  return seen;
}

async function openForm(page: Page) {
  await page.goto('/#/historia');
  await page.waitForFunction(() => sessionStorage.getItem('gym.feedbackScreen') === '/historia');
  await page.goto('/#/ustawienia');
  await page.getByRole('link', { name: 'Zgłoś błąd lub pomysł' }).click();
  await expect(page.getByRole('heading', { name: 'Zgłoś błąd lub pomysł' })).toBeVisible();
}

test('zgłoszenie: opis, zdjęcia, nagranie, metadane widoczne przed wysłaniem, ekran podziękowania', async ({ page }) => {
  const seen = await fakeServer(page);
  await openForm(page);

  const meta = page.getByRole('region', { name: 'Dołączone automatycznie' });
  await expect(meta).toContainText('Wersja aplikacji');
  await expect(meta).toContainText('#/historia');
  await expect(meta).toContainText('polski');

  await page.getByRole('button', { name: 'Wyślij' }).click();
  await expect(page.getByRole('alert')).toHaveText('Napisz kilka słów.');

  await page.getByRole('radio', { name: 'Pomysł' }).click();
  await page.getByLabel('Opis').fill('Przydałby się ciemniejszy motyw.');
  await page.getByLabel('Kontakt lub nick (opcjonalnie)').fill('Ola');

  await page.getByTestId('feedback-images').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: PNG },
    { name: 'b.png', mimeType: 'image/png', buffer: PNG },
  ]);
  await expect(page.getByRole('img', { name: /Zdjęcie \d/ })).toHaveCount(2);
  await page.getByRole('button', { name: 'Usuń zdjęcie 2' }).click();
  await expect(page.getByRole('img', { name: /Zdjęcie \d/ })).toHaveCount(1);

  await page.getByTestId('feedback-video').setInputFiles({ name: 'big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(16 * 1024 * 1024) });
  await expect(page.getByRole('alert')).toContainText('limit to 15 MB');
  await page.getByTestId('feedback-video').setInputFiles({ name: 'clip.mov', mimeType: '', buffer: Buffer.alloc(200_000, 1) });
  await expect(page.getByRole('button', { name: 'Usuń nagranie' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // docs screenshot: the floating nav would cover the middle of a full-page shot
  const nav = await page.addStyleTag({ content: '.bottom-nav { display: none !important; }' });
  await page.screenshot({ path: 'test-results/feedback-form.png', fullPage: true });
  await nav.evaluate((el) => el.remove());

  await page.getByRole('button', { name: 'Wyślij' }).click();
  await expect(page.getByRole('status')).toContainText('Dzięki! Przeczytamy to.');
  expect(seen.body).toMatchObject({ kind: 'idea', text: 'Przydałby się ciemniejszy motyw.', contact: 'Ola', lang: 'pl', screen: '#/historia' });
  expect(String(seen.body?.version)).toMatch(/^0\.9\.\d+$/);
  expect(Object.keys(seen.body ?? {}).sort()).toEqual(['contact', 'device', 'kind', 'lang', 'screen', 'text', 'version']);
  expect(seen.files.map((f) => f.type)).toEqual(['image/jpeg', 'video/quicktime']);
  expect(seen.files[0].size).toBeLessThanOrEqual(400 * 1024);
  expect(seen.files[1].size).toBe(200_000);

  // the draft is gone after sending
  await page.getByRole('button', { name: 'Wyślij kolejne' }).click();
  await expect(page.getByLabel('Opis')).toHaveValue('');
});

test('zgłoszenie bez internetu: komunikat, opis zostaje na telefonie', async ({ page, context }) => {
  await openForm(page);
  await page.getByLabel('Opis').fill('Lista ćwiczeń skacze.');
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Wyślij' }).click();
  await expect(page.getByRole('alert')).toContainText('Brak internetu');
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByLabel('Opis')).toHaveValue('Lista ćwiczeń skacze.');
});
