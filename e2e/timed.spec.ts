import { test, expect, type Page } from '@playwright/test';

async function pickExercise(page: Page, query: string, name: string) {
  const picker = page.getByRole('dialog', { name: 'Dodaj ćwiczenia' });
  await picker.getByRole('searchbox', { name: 'Szukaj ćwiczenia' }).fill(query);
  await picker.getByRole('button', { name, exact: true }).click({ timeout: 15_000 });
}

function panel(page: Page, name: string) {
  return page.getByRole('region', { name });
}

async function finish(page: Page) {
  await page.getByRole('button', { name: 'Zakończ' }).click();
  await page.getByRole('dialog', { name: 'Zakończyć trening?' }).getByRole('button', { name: 'Zakończ trening' }).click();
  await expect(page).toHaveURL(/#\/trening\/podsumowanie\//);
  await expect(page.getByText('Trening zakończony')).toBeVisible();
}

test('deska z planu: czas, stoper, zaliczenie, podsumowanie', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/#/plany');
  await page.getByRole('button', { name: 'Nowy plan' }).click();
  await page.getByRole('dialog', { name: 'Nowy plan' }).getByLabel('Nazwa').fill('Plan');
  await page.getByRole('dialog', { name: 'Nowy plan' }).getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Dodaj dzień' }).click();
  await page.getByRole('dialog', { name: 'Nowy dzień' }).getByLabel('Nazwa').fill('Core');
  await page.getByRole('dialog', { name: 'Nowy dzień' }).getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Dodaj ćwiczenia' }).click();
  await pickExercise(page, 'plank', 'Deska');
  await page.getByRole('button', { name: 'Gotowe (1)' }).click();
  await expect(page.getByLabel('Cel (s)')).toHaveValue('30');

  await page.goto('/#/');
  await expect(page.locator('.start-list')).toContainText('× 0:30');
  await page.getByRole('button', { name: 'Rozpocznij trening' }).click();
  await expect(page).toHaveURL(/#\/trening$/);

  const plank = panel(page, 'Deska');
  await expect(plank.getByText(/3 × 0:30 · przerwa/)).toBeVisible();
  await expect(plank.getByLabel('Czas', { exact: true })).toHaveValue('0:30');
  await expect(plank.getByRole('button', { name: 'Dobierz rozgrzewkę' })).toHaveCount(0);

  await plank.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1500);
  await plank.getByRole('button', { name: 'Stop' }).click();
  await expect(plank.getByLabel('Czas', { exact: true })).toHaveValue(/^0:0[1-9]$/);

  await plank.getByRole('button', { name: 'Więcej czasu' }).click();
  await plank.getByRole('button', { name: 'Zalicz serię' }).click();
  await expect(plank.getByRole('button', { name: /Seria 1: .*zaliczona/ })).toBeVisible();

  // "Zalicz serię" with the stopwatch still running saves its time, not the planned 0:30 (0.9.47).
  await plank.getByRole('button', { name: 'Start' }).click();
  await page.waitForTimeout(1500);
  await plank.getByRole('button', { name: 'Zalicz serię' }).click();
  await expect(plank.getByRole('button', { name: /Seria 2: 0:0[1-9], zaliczona/ })).toBeVisible();
  await expect(plank.getByRole('button', { name: 'Start' })).toBeVisible();

  await finish(page);

  // A timed set can be corrected in Historia: time, not reps.
  await page.goto('/#/historia');
  await page.getByRole('link', { name: /Core/ }).first().click();
  await page.getByRole('button', { name: /Seria 2/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edytuj serię' });
  await expect(edit.getByLabel('Powtórzenia')).toHaveCount(0);
  await edit.getByLabel('Czas').fill('1:15');
  await edit.getByRole('button', { name: 'Zapisz' }).click();
  await expect(page.getByRole('button', { name: /Seria 2.*1:15/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('cardio: dystans w km i czas, zapis w historii', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/#/');
  await page.getByRole('button', { name: 'Pusty trening' }).click();
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await pickExercise(page, 'jogging treadmill', 'Jogging na bieżni');
  await page.getByRole('button', { name: 'Gotowe (1)' }).click();

  const run = panel(page, 'Jogging na bieżni');
  await expect(run.getByText('Dystans (km)')).toBeVisible();
  await run.getByLabel('Dystans', { exact: true }).fill('2,5');
  await run.getByLabel('Czas', { exact: true }).fill('20:00');
  await run.getByRole('button', { name: 'Zalicz serię' }).click();
  await expect(run.getByRole('button', { name: /Seria 1: 20:00 · 2,5 km, zaliczona/ })).toBeVisible();

  await finish(page);
  expect(errors).toEqual([]);

  await page.goto('/#/cwiczenia');
  await page.getByRole('searchbox').fill('jogging treadmill');
  await page.getByRole('link', { name: /Jogging na bieżni/ }).first().click();
  await expect(page.getByRole('region', { name: 'Historia' }).getByText('20:00 · 2,5 km').first()).toBeVisible();
});
