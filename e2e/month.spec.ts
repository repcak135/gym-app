import { test, expect, type Page } from '@playwright/test';
import { waitForAppReady } from './appReady';

// Monthly recap (0.9.34): Start card on days 1–7, detail with share image, archive in Statystyki.
// The clock is set to 5 December 2026, so the card is about November.

const NOW = new Date(2026, 11, 5, 19, 0).getTime();

async function seed(page: Page) {
  await waitForAppReady(page);
  await page.evaluate(() => {
    const day = (m: number, d: number, h = 18) => new Date(2026, m - 1, d, h).getTime();
    const workouts: object[] = [];
    const sets: object[] = [];
    let n = 0;
    const add = (at: number, items: [string, number, number, number][]) => {
      const id = `w${++n}`;
      workouts.push({ id, name: 'Trening', startedAt: at, endedAt: at + 62 * 60_000, source: 'app' });
      items.forEach(([ex, weight, reps, count], i) => {
        for (let k = 0; k < count; k++)
          sets.push({ id: `s${n}-${i}-${k}`, workoutId: id, exerciseId: ex, exerciseOrder: i, setOrder: k, weight, reps, warmup: false, completedAt: at + (i * 4 + k) * 60_000 });
      });
    };
    const SQ = 'Barbell_Squat', BP = 'Barbell_Bench_Press_-_Medium_Grip', DL = 'Barbell_Deadlift', ROW = 'Bent_Over_Barbell_Row';
    // October: 3 workouts.
    for (const d of [6, 15, 24]) add(day(10, d), [[SQ, 90, 6, 3], [BP, 70, 6, 3], [DL, 110, 5, 2]]);
    // November: 8 workouts, heavier.
    const nov = [2, 5, 9, 12, 16, 19, 23, 27];
    nov.forEach((d, i) => add(day(11, d), i % 2 === 0 ? [[SQ, 95 + (i >= 4 ? 5 : 0), 6, 3], [BP, 72.5, 7, 3], [ROW, 60, 10, 3]] : [[DL, 115 + (i >= 5 ? 5 : 0), 5, 3], [BP, 70, 8, 3], [ROW, 60, 10, 3]]));
    const body = [
      { id: 'b1', date: '2026-11-02', weightKg: 82.4, measurements: {} },
      { id: 'b2', date: '2026-11-28', weightKg: 81.1, measurements: {} },
    ];
    return new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('gym-app');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction(['workouts', 'sets', 'body'], 'readwrite');
        for (const w of workouts) tx.objectStore('workouts').put(w);
        for (const s of sets) tx.objectStore('sets').put(s);
        for (const b of body) tx.objectStore('body').put(b);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
}

test('podsumowanie miesiąca: karta na Starcie, szczegóły, obrazek, archiwum', async ({ page }) => {
  await page.clock.install({ time: NOW });
  // A phone-like Web Share that records what was shared.
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: string[] };
    w.__shared = [];
    Object.assign(navigator, {
      canShare: (d: { files?: File[] }) => !!d.files?.length,
      share: async (d: Record<string, unknown>) => {
        w.__shared.push(Object.keys(d).join(',') + ':' + (d.files as File[]).map((f) => f.name).join(','));
      },
    });
  });
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await seed(page);
  await page.reload();

  const card = page.getByRole('region', { name: 'Podsumowanie miesiąca' });
  await expect(card).toContainText('Listopad w skrócie');
  await expect(card).toContainText('8 treningów');
  await expect(card).toContainText('3 nowe rekordy');
  await expect(card).toContainText('↑ 5 więcej niż miesiąc wcześniej');
  await card.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'docs/screenshots/month-card.png' });

  await card.getByRole('link').click();
  await expect(page).toHaveURL(/#\/statystyki\/miesiac\/2026-11$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Listopad 2026');
  await expect(page.getByRole('group', { name: 'Treningi' })).toContainText('8');
  await expect(page.getByRole('group', { name: 'Masa ciała' })).toContainText('−1,3 kg');
  await expect(page.getByRole('group', { name: 'Najczęstsze ćwiczenie' })).toContainText('8 treningów');
  await expect(page.getByText('Rekordy miesiąca')).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'docs/screenshots/month-detail.png' });

  // Share (0.9.35): a preview sheet with the real image first.
  await page.getByRole('button', { name: 'Udostępnij obrazek' }).click();
  const sheet = page.getByRole('dialog', { name: 'Podgląd obrazka' });
  const img = sheet.getByRole('img', { name: 'Obrazek: Listopad 2026 w skrócie' });
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1080);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'docs/screenshots/month-share-preview.png' });

  // "Wyślij" shares the file only (no title/text, so iOS shows the picture, not a file icon).
  await sheet.getByRole('button', { name: 'Wyślij' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual([['files', 'banana-gym-2026-11.png'].join(':')]);

  // "Zapisz obrazek": a PNG download.
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Zapisz obrazek' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('banana-gym-2026-11.png');
  await file.saveAs('docs/screenshots/month-share.png');
  await expect(sheet.getByRole('status')).toContainText('Obrazek zapisany');
  await sheet.getByRole('button', { name: 'Zamknij' }).click();
  await expect(sheet).toHaveCount(0);

  // Archive in Statystyki: November and October, not the current month.
  await page.goto('/#/statystyki');
  await page.getByRole('link', { name: 'Podsumowania miesięcy' }).click();
  const list = page.getByRole('listitem');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText('Listopad 2026');
  await expect(list.nth(1)).toContainText('Październik 2026');

  // ✕ hides the card for this month on this phone.
  await page.goto('/#/');
  await card.getByRole('button', { name: 'Ukryj podsumowanie miesiąca' }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Podsumowanie miesiąca' })).toHaveCount(0);
});
