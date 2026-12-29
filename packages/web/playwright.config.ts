import { defineConfig, devices } from '@playwright/test';

/**
 * One headless Chromium worker: the spec boots its own page server and a
 * vitrinka stub per run (see e2e/recorder.spec.ts), so nothing external is
 * needed. `bun run test:e2e:web` from the repo root.
 */
export default defineConfig({
  testDir: './e2e',
  workers: 1,
  // The release of the CLI merges its export here by itself once this suite is
  // green, so one hiccup must not stop it: CI tries a failed test once more and
  // names it flaky. The trace of the try that failed is kept to find out why.
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { ...devices['Desktop Chrome'], headless: true, trace: 'retain-on-first-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
