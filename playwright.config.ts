import { defineConfig } from '@playwright/test'

const puerto = 5199
const iphone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true }

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // Un solo servidor para los dos navegadores: Vite no deja abrir varios del mismo proyecto.
  workers: 4,
  fullyParallel: true,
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
