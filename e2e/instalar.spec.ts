import { devices, expect, test } from '@playwright/test'
import { abrirApp, simularToques } from './app'

test.use({ userAgent: devices['iPhone 15'].userAgent })

test('en Safari de iPhone, sin instalar, primero explica cómo instalarla', async ({ page }) => {
  simularToques(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Instala la app' })).toBeVisible()
  await expect(page.getByText('Agregar a inicio')).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Usarla en Safari' }).click()
  await expect(page.getByRole('navigation')).toBeVisible()
})

test('ya instalada, abre directo', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await abrirApp(page)
  await expect(page.getByRole('heading', { name: 'Instala la app' })).toHaveCount(0)
})
