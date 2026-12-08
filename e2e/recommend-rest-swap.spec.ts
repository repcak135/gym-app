import { test, expect, type Page } from '@playwright/test';

const BENCH = 'Wyciskanie sztangi na ławce płaskiej';
const SQUAT = 'Przysiad ze sztangą';

const panel = (page: Page, name: string) => page.getByRole('region', { name });

async function pickExercise(page: Page, query: string, name: string) {
  const picker = page.getByRole('dialog', { name: 'Dodaj ćwiczenia' });
  await picker.getByRole('searchbox', { name: 'Szukaj ćwiczenia' }).fill(query);
  await picker.getByRole('button', { name, exact: true }).click({ timeout: 15_000 });
}

async function workoutWithTwo(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Pusty trening' }).click();
  await page.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await pickExercise(page, 'barbell bench press', BENCH);
  await pickExercise(page, 'squat', SQUAT);
  await page.getByRole('button', { name: 'Gotowe (2)' }).click();
  await expect(panel(page, BENCH)).toBeVisible();
}

test('Poleć znajomemu: strona z kodem QR i linkiem do aplikacji', async ({ page }) => {
  await page.goto('/#/ustawienia');
  await page.getByRole('link', { name: 'Poleć znajomemu' }).click();
  await expect(page).toHaveURL(/#\/ustawienia\/polec/);
  await expect(page.getByRole('heading', { name: 'Poleć znajomemu' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Kod QR z linkiem do Banana Gym' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Link do aplikacji' })).toHaveValue(new RegExp(`^${new URL(page.url()).origin}`));
  await expect(page.getByRole('heading', { name: 'Jak zainstalować' })).toBeVisible();
});

test('przerwa: zmiana na 3:00 w trakcie treningu', async ({ page }) => {
  await workoutWithTwo(page);
  const rest = panel(page, BENCH).getByRole('button', { name: 'Zmień przerwę' });
  await expect(rest).not.toContainText('3:00');
  await rest.click();
  const sheet = page.getByRole('dialog', { name: `Przerwa: ${BENCH}` });
  await sheet.getByLabel('Długość przerwy').selectOption({ label: '3:00' });
  await sheet.getByRole('button', { name: 'Zapisz' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(panel(page, BENCH).getByRole('button', { name: 'Zmień przerwę' })).toContainText('3:00');
});

test('lista ćwiczeń: zamiana otwiera wybór, a po zaliczonej serii pokazuje odmowę', async ({ page }) => {
  await workoutWithTwo(page);
  await page.getByRole('button', { name: 'Lista ćwiczeń' }).click();
  const list = page.getByRole('list', { name: 'Lista ćwiczeń' });

  await list.getByRole('button', { name: `Zamień: ${SQUAT}` }).click();
  const picker = page.getByRole('dialog', { name: `Zamień: ${SQUAT}` });
  await expect(picker).toBeVisible();
  await picker.locator('.picker__close').click();
  await expect(picker).toHaveCount(0);

  // complete a set on the bench, then its swap is refused
  // (wait for each list toggle to land: under load a second tap could hit before the first rendered)
  await expect(list).toBeVisible();
  await page.getByRole('button', { name: 'Lista ćwiczeń' }).click();
  await expect(list).toHaveCount(0);
  await panel(page, BENCH).getByRole('button', { name: 'Zalicz serię' }).first().click();
  await expect(panel(page, BENCH).getByRole('button', { name: /^Seria 1:/ })).toHaveClass(/done/);
  await page.getByRole('button', { name: 'Lista ćwiczeń' }).click();
  await expect(list).toBeVisible();
  await list.getByRole('button', { name: `Zamień: ${BENCH}` }).click();
  await expect(page.getByText('Nie można zamienić')).toBeVisible();
  await expect(page.getByRole('dialog', { name: `Zamień: ${BENCH}` })).toHaveCount(0);
});
