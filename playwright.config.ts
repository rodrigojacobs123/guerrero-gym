import { defineConfig } from '@playwright/test'

const puerto = 5199
// Con `npm run dev` abierto, Vite no deja arrancar otro: URL_PRUEBAS=http://localhost:5173 npm run e2e
const abierto = process.env.URL_PRUEBAS
const iphone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true }

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'publicada/**',
  timeout: 60_000,
  // Un solo servidor para los dos navegadores: Vite no deja abrir varios del mismo proyecto.
  workers: 4,
  fullyParallel: true,
  use: { baseURL: abierto ?? `http://localhost:${puerto}` },
  projects: [
    { name: 'chromium', use: { ...iphone, browserName: 'chromium' } },
    { name: 'webkit', use: { ...iphone, browserName: 'webkit' } },
  ],
  webServer: abierto ? undefined : {
    command: `npx vite --port ${puerto} --strictPort`,
    port: puerto,
    reuseExistingServer: false,
  },
})
