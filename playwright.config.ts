import { defineConfig } from '@playwright/test'

const puerto = Number(process.env.PUERTO ?? 5199)
const iphone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true }

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://localhost:${puerto}` },
  projects: [
    { name: 'chromium', use: { ...iphone, browserName: 'chromium' } },
    { name: 'webkit', use: { ...iphone, browserName: 'webkit' } },
  ],
  webServer: {
    command: `npx vite --port ${puerto} --strictPort`,
    port: puerto,
    reuseExistingServer: false,
  },
})
