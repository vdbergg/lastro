import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4392);

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  use: { baseURL: `http://localhost:${port}` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx astro dev --port ${port} --ignore-lock`,
    url: `http://localhost:${port}/health`,
    reuseExistingServer: false,
    env: { CLOUDFLARE_ENV: 'e2e' },
    timeout: 60_000,
  },
});
