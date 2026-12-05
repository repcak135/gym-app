import { test, expect } from '@playwright/test';

const BENCH = 'Wyciskanie sztangi na ławce płaskiej';
const SHOTS = process.env.HINT_SHOTS;

test('podpowiedzi: pierwszy raz, potem seria 1 za ciężka → lżej w serii 2', async ({ page }) => {
  await page.goto('/#/plany');
  await page.getByRole('button', { name: 'Nowy plan' }).click();
  await page.getByRole('dialog', { name: 'Nowy plan' }).getByLabel('Nazwa').fill('Plan');
  await page.getByRole('dialog', { name: 'Nowy plan' }).getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Dodaj dzień' }).click();
  await page.getByRole('dialog', { name: 'Nowy dzień' }).getByLabel('Nazwa').fill('A');
  await page.getByRole('dialog', { name: 'Nowy dzień' }).getByRole('button', { name: 'Zapisz' }).click();
  await page.getByRole('button', { name: 'Dodaj ćwiczenia' }).click();
  const picker = page.getByRole('dialog', { name: 'Dodaj ćwiczenia' });
  await picker.getByRole('searchbox', { name: 'Szukaj ćwiczenia' }).fill('barbell bench press');
  await picker.getByRole('button', { name: BENCH, exact: true }).click({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Gotowe (1)' }).click();
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Rozpocznij trening' }).click();

  const bench = page.getByRole('region', { name: BENCH });
  await expect(bench.getByText('Pierwszy raz — dobierz ciężar na 8–12 powt. z 1–2 w zapasie')).toBeVisible();
  await expect(bench.getByRole('button', { name: /^Zastosuj/ })).toHaveCount(0);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/hint-first.png` });

  await bench.getByLabel('Ciężar').fill('40');
  await bench.getByLabel('Powtórzenia').fill('5');
  await bench.getByRole('button', { name: 'Zalicz serię' }).click();
  await expect(bench.getByText('Seria 1 dziś za ciężka — weź 35 kg i zrób 8')).toBeVisible();
  await expect(bench.getByRole('button', { name: 'Zastosuj 35 kg × 8' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/hint-today.png` });
});
