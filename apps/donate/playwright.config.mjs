// @ts-check
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4300);

/**
 * Smoke and accessibility tests against the production server build.
 * Prerequisites: `docker compose up -d`, `npm run build`,
 * `npm run db:migrate` and `npm run db:seed` (with the server running).
 */
export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  reporter: process.env.CI ? 'github' : 'list',
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  use: { baseURL: `http://localhost:${String(port)}` },
  webServer: {
    command: 'node dist/donate/server/server.mjs',
    cwd: '../..',
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
    url: `http://localhost:${String(port)}/api/health`,
  },
});
