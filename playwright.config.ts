import { defineConfig, devices } from '@playwright/test';

export const chromiumProject = { name: 'chromium', use: { ...devices['Desktop Chrome'] } };

// Rendering tests timed out while other browser workers were active.
const sequentialTests = /@sequential\b|\boffice-worker\.spec\.ts\b/;

export default defineConfig({
  testDir: 'tests',
  testIgnore: 'production.spec.ts',
  workers: 2,
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'on-first-retry'
  },
  webServer: {
    command: 'npm run preview:debug -- --host 127.0.0.1',
    port: 4173,
    reuseExistingServer: false
  },
  projects: [
    {
      ...chromiumProject,
      grepInvert: sequentialTests,
      // Run the sequential tests after the parallel tests, including after failures.
      teardown: 'chromium-sequential'
    },
    {
      ...chromiumProject,
      name: 'chromium-sequential',
      grep: sequentialTests,
      workers: 1
    }
  ]
});
