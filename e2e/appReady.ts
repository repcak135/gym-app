import { expect, type Page } from '@playwright/test';

/**
 * Waits until a fresh install has stored its version (lastSeenVersion). Seeding workouts before that
 * made the app see "data, but no version" = an update, and "Co nowego" covered the screen: the cause of
 * the flaky swipe and timeout failures (found 2026-12-08). Call it before writing seed data.
 */
export async function waitForAppReady(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<string | null>((resolve) => {
              const open = indexedDB.open('gym-app');
              // Asked before the app created its database: do not leave an empty one behind, it blocks the app.
              open.onupgradeneeded = () => open.transaction!.abort();
              open.onerror = () => resolve(null);
              open.onsuccess = () => {
                try {
                  const get = open.result.transaction('settings').objectStore('settings').get('app');
                  get.onsuccess = () => {
                    open.result.close();
                    resolve((get.result as { lastSeenVersion?: string } | undefined)?.lastSeenVersion ?? null);
                  };
                  get.onerror = () => resolve(null);
                } catch {
                  resolve(null);
                }
              };
            }),
        ),
      { timeout: 10_000 },
    )
    .not.toBeNull();
}
