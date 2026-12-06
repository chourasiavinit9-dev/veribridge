import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:3100' },
  // PW_CHANNEL=chrome runs against an installed Chrome when the bundled Chromium cannot be downloaded.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  webServer: {
    command: 'npm run build && npx next start -p 3100',
    url: 'http://127.0.0.1:3100/api/health',
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { GEMINI_API_KEY: 'e2e-placeholder-key' },
  },
})
