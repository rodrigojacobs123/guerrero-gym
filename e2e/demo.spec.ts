import { expect, test } from '@playwright/test'
import { abrir } from './ayudas'

test('los controles se tocan con el pulgar y nada se sale de la pantalla', async ({ page }) => {
  await abrir(page)
  const controles = page.locator('button, input, label:has(input)')
  expect(await controles.count()).toBeGreaterThanOrEqual(6)
  for (const control of await page.locator('button, input[type=range], label:has(input[type=checkbox])').all()) {
    const caja = (await control.boundingBox())!
    expect(caja.height).toBeGreaterThanOrEqual(44)
    expect(caja.x).toBeGreaterThanOrEqual(0)
    expect(caja.x + caja.width).toBeLessThanOrEqual(393)
    expect(caja.y + caja.height).toBeLessThanOrEqual(852)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(393)
})

test('el guerrero ocupa al menos la mitad de la pantalla', async ({ page }) => {
  await abrir(page)
  expect((await page.locator('canvas').boundingBox())!.height).toBeGreaterThan(426)
})

test('el deslizador cambia el nivel del guerrero', async ({ page }) => {
  await abrir(page)
  await page.getByLabel('Hombros').fill('3')
  await expect.poll(() => page.evaluate(() => window.guerrero!.nivelesActuales().hombros)).toBe(3)
  await expect(page.getByText('3 de 5')).toBeVisible()
})

test('"Ver crecer" lleva las dos zonas de 0 a 5', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Ver crecer' }).click()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.guerrero!.nivelesActuales().hombros)).toBeLessThan(2.5)
  await expect
    .poll(() => page.evaluate(() => window.guerrero!.nivelesActuales()), { timeout: 12_000 })
    .toEqual({ hombros: 5, espalda: 5 })
  await expect(page.getByLabel('Hombros')).toHaveValue('5')
})

test('muestra los cuadros por segundo', async ({ page }) => {
  await abrir(page)
  await expect(page.getByText(/^\d+ fps$/)).toBeVisible()
})

test('respeta el ajuste de reducir movimiento del teléfono', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrir(page)
  await expect(page.getByLabel('Movimiento reducido')).toBeChecked()
  expect(await page.evaluate(() => window.guerrero!.visibles().particulas)).toBe(false)
})
