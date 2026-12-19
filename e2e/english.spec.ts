import { test, expect } from '@playwright/test';

// A new install on an English phone starts in English (spec 2026-12-03-english-version-design).
test.use({ locale: 'en-US' });

test('English: a new install follows the phone, key screens read in English, switch back to Polish', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  const nav = page.getByRole('navigation');
  for (const name of ['Home', 'Plans', 'Exercises', 'History', 'Stats']) {
    await expect(nav.getByRole('link', { name })).toBeVisible();
  }

  // Plans: add a template.
  await page.goto('/#/plany');
  await page.getByRole('button', { name: 'Add from template' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Plan templates' })).toBeVisible();
  await page.getByRole('button', { name: /Beginner full body — men/ }).click();
  await page.getByRole('button', { name: 'Add this plan' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Beginner full body — men' })).toBeVisible();
  await expect(page).toHaveURL(/#\/plany\/[^/]+$/);
  await expect(page.getByText('Active', { exact: true })).toBeVisible(); // saved before we leave

  // Exercise card: English name, tips and instructions.
  await page.goto('/#/cwiczenia/Barbell_Bench_Press_-_Medium_Grip');
  await expect(page.getByRole('heading', { level: 1, name: 'Barbell Bench Press - Medium Grip' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'Tips' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/shoulder blades/).first()).toBeVisible();

  // Workout.
  await page.goto('/');
  await page.getByRole('button', { name: 'Start workout' }).click();
  await expect(page.getByRole('button', { name: 'Complete set' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Barbell Squat' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await expect(page.getByRole('button', { name: /^Set 1/ }).first()).toHaveClass(/done/);
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByRole('button', { name: 'Finish workout' }).click();
  await expect(page).toHaveURL(/podsumowanie/); // saved before we leave

  // Stats and settings.
  await page.goto('/#/statystyki');
  await expect(page.getByRole('heading', { level: 1, name: 'Stats' })).toBeVisible();
  await page.goto('/#/ustawienia');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();

  // Back to Polish: the app reloads in Polish and stays so.
  await page.getByRole('radio', { name: 'Polski' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ustawienia' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Start' })).toBeVisible();
});
