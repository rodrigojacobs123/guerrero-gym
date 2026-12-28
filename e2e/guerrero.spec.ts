import { expect, test } from '@playwright/test'
import { abrir, cambios, congelar, foto, type Caja } from './ayudas'

const CABEZA: Caja = [0.4, 0.03, 0.6, 0.175]
const HOMBRO: Caja = [0.22, 0.2, 0.37, 0.31]
const COSTADO: Caja = [0.31, 0.33, 0.42, 0.43]
const PIERNAS: Caja = [0.3, 0.55, 0.7, 0.95]

test('se dibuja sin errores y respira', async ({ page }) => {
  const errores = await abrir(page)
  const antes = await foto(page)
  await page.waitForTimeout(1500)
  expect(await cambios(page, antes, await foto(page), [0.3, 0.2, 0.7, 0.5])).toBeGreaterThan(0.002)
  expect(errores).toEqual([])
})

test('subir hombros ensancha solo esa zona', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const antes = await foto(page)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ hombros: 5 }, 0))
  const despues = await foto(page)
  expect(await cambios(page, antes, despues, HOMBRO)).toBeGreaterThan(0.1)
  expect(await cambios(page, antes, despues, CABEZA)).toBe(0)
  expect(await cambios(page, antes, despues, PIERNAS)).toBe(0)
})

test('subir espalda ensancha el costado sin tocar la cabeza', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const antes = await foto(page)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ espalda: 5 }, 0))
  const despues = await foto(page)
  expect(await cambios(page, antes, despues, COSTADO)).toBeGreaterThan(0.1)
  expect(await cambios(page, antes, despues, CABEZA)).toBe(0)
})

test('si falta una capa, dice cuál', async ({ page }) => {
  await page.route('**/arte-privado/**/musculoso.png', (r) => r.fulfill({ status: 404 }))
  await page.goto('/?forma=prueba')
  await expect(page.getByRole('alert')).toContainText('Falta la imagen musculoso.png')
})
