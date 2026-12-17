import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.STOREFRONT_URL ?? 'http://localhost:3100';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  webServer: process.env.STOREFRONT_URL
    ? undefined
    : {
        command: 'bun run build && bun run start -- -p 3100',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000
      },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }]
});
