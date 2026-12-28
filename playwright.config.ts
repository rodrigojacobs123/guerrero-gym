import { defineConfig } from '@playwright/test'

const iphone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true }

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: 'http://localhost:5199' },
  projects: [
    { name: 'chromium', use: { ...iphone, browserName: 'chromium' } },
    { name: 'webkit', use: { ...iphone, browserName: 'webkit' } },
  ],
  webServer: {
    command: 'npx vite --port 5199 --strictPort',
    port: 5199,
    reuseExistingServer: false,
  },
})
