import { defineConfig } from '@playwright/test';

// The demo steps in a real browser against a running backend with the sample data (FIG_BACKEND_URL, default
// http://localhost:8080, and its SAMPLE_USER_PASSWORD). Playwright starts `vite preview`, which forwards /api to it.
// E2E_BASE_URL instead tests a UI that already runs, for example the Docker one: E2E_BASE_URL=http://localhost:8081
// FIG_BACKEND_URL=http://localhost:8081 (nginx forwards /api).
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: external ?? 'http://localhost:4173',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  webServer: external
    ? undefined
    : {
        command: 'npm run build && npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
