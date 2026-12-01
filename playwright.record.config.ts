import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.RECORD_PORT ?? 4393);

export default defineConfig({
  testDir: 'tests/record',
  testMatch: '*.record.ts',
  outputDir: 'test-results/record',
  timeout: 120_000,
  use: { baseURL: `http://localhost:${port}`, ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
  webServer: {
    command: `npx astro dev --port ${port} --ignore-lock`,
    url: `http://localhost:${port}/health`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
