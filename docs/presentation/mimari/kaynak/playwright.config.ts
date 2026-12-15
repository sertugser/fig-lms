import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: ['test/**/*.spec.ts'],
  timeout: 60_000,
  workers: 1,
  reporter: 'line',
  use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
});
