import { test, expect, type Page } from '@playwright/test';

const HANDLE = 'Przeciągnij, aby zmienić kolejność';

/** Empty workout with `n` exercises picked from a search, list view open. Returns the names in order. */
async function workoutWith(page: Page, n: number): Promise<string[]> {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Pusty trening' }).click();
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  const picker = page.getByRole('dialog', { name: 'Dodaj ćwiczenia' });
  await picker.getByRole('searchbox', { name: 'Szukaj ćwiczenia' }).fill('press');
  const rows = picker.locator('.picker__row');
  await expect(rows.nth(n - 1)).toBeVisible({ timeout: 15_000 });
  for (let i = 0; i < n; i++) await rows.nth(i).click();
  await page.getByRole('button', { name: `Gotowe (${n})` }).click();
  await page.getByRole('button', { name: 'Lista ćwiczeń' }).click();
  const items = page.getByRole('list', { name: 'Lista ćwiczeń' }).getByRole('listitem');
  await expect(items).toHaveCount(n);
  return items.locator('.wl-row__name').allTextContents();
}

const names = (page: Page) =>
  page.getByRole('list', { name: 'Lista ćwiczeń' }).getByRole('listitem').locator('.wl-row__name').allTextContents();

test('przeciąganie: sąsiedzi rozsuwają się, miejsce upuszczenia jest widoczne, kolejność się zapisuje', async ({ page }) => {
  const before = await workoutWith(page, 3);
  const items = page.getByRole('list', { name: 'Lista ćwiczeń' }).getByRole('listitem');
  const h = (await items.nth(0).getByRole('button', { name: HANDLE }).boundingBox())!;
  const last = (await items.nth(2).boundingBox())!;
  const x = h.x + h.width / 2;
  await page.mouse.move(x, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, last.y + last.height / 2 + 10, { steps: 12 });
  await page.waitForTimeout(250);

  // the dragged card is lifted and opaque; the other two moved up; the dashed slot is at the bottom
  const dragged = page.locator('.wl-item.drag-lifted');
  await expect(dragged).toHaveCount(1);
  expect(await dragged.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
  const shifts = await page.locator('.wl-item').evaluateAll((els) => els.map((e) => new DOMMatrix(getComputedStyle(e).transform).m42));
  expect(shifts[1]).toBeLessThan(-40);
  expect(shifts[2]).toBeLessThan(-40);
  const slot = (await page.locator('.wl-placeholder').boundingBox())!;
  // the slot ends where the list ends (cards can differ in height, so compare bottoms)
  expect(Math.abs(slot.y + slot.height - (last.y + last.height))).toBeLessThan(6);
  await page.screenshot({ path: 'test-results/reorder-mid-drag.png' });

  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual([before[1], before[2], before[0]]);
  // no transform is left behind
  await expect(page.locator('.wl-item[style*="transform"]')).toHaveCount(0);
  await expect(page.locator('.wl-placeholder')).toBeHidden();

  // the order is saved: it survives a reload
  await page.reload();
  await page.getByRole('button', { name: 'Lista ćwiczeń' }).click();
  await expect.poll(() => names(page)).toEqual([before[1], before[2], before[0]]);
});

test('przeciąganie przy krawędzi przewija długą listę; anulowanie przywraca kolejność', async ({ page }) => {
  const before = await workoutWith(page, 9);
  const list = page.locator('.workout-list');
  const items = page.getByRole('list', { name: 'Lista ćwiczeń' }).getByRole('listitem');
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);

  // hold the first card near the bottom edge: the list scrolls by itself
  const h = (await items.nth(0).getByRole('button', { name: HANDLE }).boundingBox())!;
  const box = (await list.boundingBox())!;
  const x = h.x + h.width / 2;
  await page.mouse.move(x, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height - 150, { steps: 10 });
  await page.mouse.move(x, box.y + box.height - 30, { steps: 4 });
  await expect.poll(() => list.evaluate((el) => el.scrollTop), { timeout: 4000 }).toBeGreaterThan(150);

  // the phone cancels the gesture (e.g. a call): everything goes back, nothing is saved
  await page.locator('.wl-item.drag-lifted .wl-handle').dispatchEvent('pointercancel', { pointerId: 1, isPrimary: true, pointerType: 'mouse' });
  await page.mouse.up();
  // it glides back, then the inline styles are gone
  await expect(page.locator('.wl-item[style*="transform"]')).toHaveCount(0, { timeout: 2000 });
  expect(await names(page)).toEqual(before);

  // a real drop after scrolling lands lower in the list
  await list.evaluate((el) => { el.scrollTop = 0; });
  const h2 = (await items.nth(0).getByRole('button', { name: HANDLE }).boundingBox())!;
  await page.mouse.move(x, h2.y + h2.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, box.y + box.height - 150, { steps: 10 });
  await page.mouse.move(x, box.y + box.height - 30, { steps: 4 });
  await expect.poll(() => list.evaluate((el) => el.scrollTop), { timeout: 4000 }).toBeGreaterThan(150);
  await page.mouse.move(x, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await names(page)).indexOf(before[0])).toBeGreaterThan(3);
  expect([...(await names(page))].sort()).toEqual([...before].sort());
});
