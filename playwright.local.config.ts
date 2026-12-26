import { defineConfig, devices } from '@playwright/test';
const base = process.env.PWA_BASE_PATH || '/';
export default defineConfig({
  testDir: 'tests/local-browser',
  outputDir: 'test-results/local',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4174' + base,
    ...devices['iPhone SE'],
    defaultBrowserType: 'chromium',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
  webServer: {
    command: `VITE_BASE_PATH=${base} npm run preview:local -- --strictPort`,
    url: 'http://127.0.0.1:4174' + base,
    reuseExistingServer: !process.env.CI,
  },
});
