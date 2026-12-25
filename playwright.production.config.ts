import { defineConfig } from '@playwright/test';
import config, { chromiumProject } from './playwright.config';

export default defineConfig({
  ...config,
  testMatch: 'production.spec.ts',
  testIgnore: [],
  projects: [chromiumProject],
  use: { ...config.use, baseURL: 'http://127.0.0.1:4174' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4174',
    port: 4174,
    reuseExistingServer: false,
  },
});
