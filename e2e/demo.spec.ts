import { expect, test } from '@playwright/test'
import { abrir } from './ayudas'

test('los controles se tocan con el pulgar y nada se sale de la pantalla', async ({ page }) => {
  await abrir(page)
  const controles = page.locator('button, select, input, label:has(input)')
  expect(await controles.count()).toBeGreaterThanOrEqual(6)
  for (const control of await page.locator('button, select, input[type=range], label:has(input[type=checkbox])').all()) {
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
  await page.getByLabel('Zona').selectOption('Hombros')
  await page.getByLabel('Nivel').fill('3')
  await expect.poll(() => page.evaluate(() => window.guerrero!.nivelesActuales())).toMatchObject({ hombros: 3, pecho: 0 })
  await expect(page.getByText('3 de 5')).toBeVisible()
})

test('"Ver crecer" lleva las 8 zonas de 0 a 5', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Ver crecer' }).click()
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.guerrero!.nivelesActuales().hombros)).toBeLessThan(2.5)
  await expect
    .poll(() => page.evaluate(() => window.guerrero!.nivelesActuales()), { timeout: 12_000 })
    .toEqual({ pecho: 5, espalda: 5, hombros: 5, biceps: 5, triceps: 5, antebrazo: 5, trapecio: 5, piernas: 5 })
  await expect(page.getByLabel('Nivel')).toHaveValue('5')
})

test('se pueden ver los efectos de las 6 formas', async ({ page }) => {
  await abrir(page)
  await expect(page.getByLabel('Efectos').locator('option')).toHaveCount(6)
  await page.getByLabel('Efectos').selectOption('Forja')
  await expect.poll(() => page.evaluate(() => window.guerrero!.formaActual())).toBe(4)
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
