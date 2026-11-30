import { defineConfig, devices } from '@playwright/test';

/**
 * ShopEase E2E suite.
 * - Starts the API itself against a SEPARATE database (shopease_test) with the test-reset endpoint enabled,
 *   so the suite never touches your development data.
 * - Reuses the Vite dev server if it is already running, otherwise starts it.
 * - workers: 1 because every test resets the shared database (tests are independent but not parallel-safe).
 * - Runs on Chromium, Firefox and WebKit (cross-browser compatibility, as the project PDF suggests).
 */
export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.js',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'results/results.json' }]],
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: [
    {
      command: 'node src/index.js',
      cwd: '../server',
      url: 'http://localhost:5001/api/health',
      reuseExistingServer: false,
      env: {
        PORT: '5001',
        MONGO_URI: 'mongodb://127.0.0.1:27017/shopease_test',
        JWT_SECRET: 'test-secret',
        ENABLE_TEST_RESET: 'true',
      },
    },
    {
      command: 'npm run dev',
      cwd: '../client',
      url: 'http://localhost:5174',
      reuseExistingServer: true,
    },
  ],
});
