import { defineConfig, devices } from '@playwright/test'

// Fixtures compute dates in Node; keep them on the same calendar as the browser (CI runs in UTC).
process.env.TZ = 'Asia/Jakarta'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'id-ID',
    timezoneId: 'Asia/Jakarta',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    // Firefox cannot emulate a phone, so it gets the size and the touch screen of one.
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 412, height: 839 }, hasTouch: true },
    },
    { name: 'webkit', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
})
