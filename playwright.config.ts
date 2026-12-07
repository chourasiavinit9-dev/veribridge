import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:3100' },
  // PW_CHANNEL=chrome runs against an installed Chrome when the bundled Chromium cannot be downloaded.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  // The app talks to a local mock of the Gemini API (e2e/mock-gemini.mjs), never to Google.
  webServer: [
    { command: 'node e2e/mock-gemini.mjs', url: 'http://127.0.0.1:3199/health', reuseExistingServer: !process.env.CI },
    {
      command: 'npm run build && npx next start -p 3100',
      url: 'http://127.0.0.1:3100/api/health',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
      env: { GEMINI_API_KEY: 'e2e-placeholder-key', GEMINI_MODEL: '', GOOGLE_GEMINI_BASE_URL: 'http://127.0.0.1:3199' },
    },
  ],
})
