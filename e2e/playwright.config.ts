import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BASE_URL ?? 'http://localhost:8080';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.UI_LOAD_WORKERS ? Number(process.env.UI_LOAD_WORKERS) : undefined,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'pt-BR',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /mobile-compat\.spec\.ts|tablet-compat\.spec\.ts/,
    },
    {
      name: 'mobile-iphone',
      use: {
        ...devices['iPhone 13'],
        // Layout/touch via Chromium com viewport iOS (WebKit nativo opcional)
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /mobile-compat\.spec\.ts/,
    },
    {
      name: 'mobile-android',
      use: {
        ...devices['Pixel 7'],
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /mobile-compat\.spec\.ts/,
    },
    {
      name: 'tablet-ipad-portrait',
      use: {
        ...devices['iPad Pro 11'],
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /tablet-compat\.spec\.ts/,
    },
    {
      name: 'tablet-ipad-landscape',
      use: {
        ...devices['iPad Pro 11 landscape'],
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /tablet-compat\.spec\.ts/,
    },
    {
      name: 'tablet-android-portrait',
      use: {
        ...devices['Galaxy Tab S4'],
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /tablet-compat\.spec\.ts/,
    },
    {
      name: 'tablet-android-landscape',
      use: {
        ...devices['Galaxy Tab S4 landscape'],
        browserName: 'chromium',
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /tablet-compat\.spec\.ts/,
    },
  ],
});
