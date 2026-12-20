import { defineConfig } from '@playwright/test'

/**
 * End-to-end tests in een echte browser tegen een lokale Supabase.
 * Start eerst: npx supabase start  (zie README → Testen)
 */
const env = {
  VITE_SUPABASE_URL: process.env.SUPABASE_TEST_URL ?? 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY: process.env.SUPABASE_TEST_ANON_KEY ?? '',
  VITE_ALLOW_SIGNUP: 'false',
}

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    locale: 'nl-BE',
    timezoneId: 'Europe/Brussels',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {},
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite --port 5174 --strictPort --mode e2e',
    url: 'http://localhost:5174',
    reuseExistingServer: true,
    env,
    timeout: 60_000,
  },
})
