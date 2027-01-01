import { defineConfig } from '@playwright/test'

const live = process.env.PETOOH_LIVE === 'true'
const local = new URL('http://127.0.0.1:4194')

export default defineConfig({
  testDir: './e2e',
  testMatch: live ? '**/release.spec.ts' : '**/*.spec.ts',
  workers: 3,
  forbidOnly: true,
  retries: 0,
  reporter: [[process.env.CI ? 'github' : 'list'], ['html', { open: 'never' }]],
  use: {
    baseURL: live ? 'https://petooh.perd.dev' : local.origin,
    viewport: { width: 1366, height: 820 },
    locale: 'en-GB',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
  ],
  webServer: live ? undefined : {
    command: `pnpm run preview --host ${local.hostname} --port ${local.port} --strictPort --bypass-lock`,
    url: local.origin,
    reuseExistingServer: false,
  },
})
