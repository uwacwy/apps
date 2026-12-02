import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: false,
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  reporter: 'list',
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  timeout: 60000,
  workers: 1,
});
