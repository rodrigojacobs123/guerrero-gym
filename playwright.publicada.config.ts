// Prueba la app compilada, la misma que se publica. Se corre con `npm run e2e:publicada`, que antes la compila.
import { defineConfig } from '@playwright/test'

const iphone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true }

export default defineConfig({
  testDir: 'e2e/publicada',
  timeout: 40_000,
  workers: 3,
  fullyParallel: true,
  projects: [
    { name: 'chromium', use: { ...iphone, browserName: 'chromium' } },
    { name: 'webkit', use: { ...iphone, browserName: 'webkit' } },
  ],
})
