import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  // The full suite runs many browsers at once; catalogue screens (4566 exercises) can need more than the 5 s default.
  expect: { timeout: 10_000 },
  timeout: 60_000,
  // One retry: a test that passes on retry is reported as flaky (load), a real bug still fails twice.
  retries: 1,
  projects: [
    {
      name: 'mobile',
      testMatch: ['shell.spec.ts', 'exercises.spec.ts', 'plans.spec.ts', 'workout.spec.ts', 'history.spec.ts', 'import.spec.ts', 'stats.spec.ts', 'body.spec.ts', 'plates.spec.ts', 'backup.spec.ts', 'plans-share.spec.ts', 'report.spec.ts', 'polish.spec.ts', 'plan-sync.spec.ts', 'workout-list.spec.ts', 'exercise-share.spec.ts', 'plan-from-history.spec.ts', 'motivation.spec.ts', 'consistency.spec.ts', 'sounds.spec.ts', 'timed.spec.ts', 'templates.spec.ts', 'theme.spec.ts', 'names-and-create.spec.ts', 'push.spec.ts', 'ranking.spec.ts', 'cloud.spec.ts', 'english.spec.ts', 'recommend-rest-swap.spec.ts', 'hints.spec.ts', 'month.spec.ts', 'reorder.spec.ts', 'feedback.spec.ts'],
      use: {
        ...devices['iPhone 13'],
        browserName: 'chromium',
      },
    },
    {
      // Android-size phone (412 × 915) with an Android user agent.
      name: 'android',
      testMatch: ['android.spec.ts', 'names-and-create.spec.ts'],
      use: {
        ...devices['Pixel 7'],
        browserName: 'chromium',
      },
    },
    {
      name: 'pwa',
      testMatch: 'pwa.spec.ts',
      use: {
        ...devices['iPhone 13'],
        browserName: 'chromium',
        baseURL: 'http://localhost:4173',
      },
    },
  ],
  use: {
    baseURL: 'http://localhost:5173',
    // Existing specs check the Polish UI; a new install follows the phone language.
    locale: 'pl-PL',
  },
  webServer: [
    {
      command: 'npm run dev -- --port 5173 --strictPort',
      url: 'http://localhost:5173',
      reuseExistingServer: true,
    },
    {
      command: 'npm run build && npm run preview -- --port 4173 --strictPort',
      url: 'http://localhost:4173',
      reuseExistingServer: true,
      timeout: 180000,
    },
  ],
});
