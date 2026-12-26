import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/local-browser',
  outputDir: 'test-results/local',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4174',
    ...devices['iPhone SE'],
    defaultBrowserType: 'chromium',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : undefined,
  },
  webServer: {
    command: 'npm run preview:local -- --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: !process.env.CI,
  },
});
