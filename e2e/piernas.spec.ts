import { expect, test } from '@playwright/test'
import { abrir, cambios, congelar, foto, type Caja } from './ayudas'

test('las piernas crecen solas, con los pies y el torso quietos', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const con = async (nivel: number) => {
    await page.evaluate((n) => {
      window.guerrero!.fijarMovimientoReducido(true)
      window.guerrero!.fijarAura(0)
      window.guerrero!.fijarNiveles({ piernas: n }, 0)
    }, nivel)
    return foto(page)
  }
  const [delgadas, fuertes] = [await con(0), await con(5)]
  const PANTORRILLAS: Caja = [0.32, 0.72, 0.68, 0.86]
  const TORSO: Caja = [0.1, 0.02, 0.9, 0.47]
  const PIES: Caja = [0.28, 0.915, 0.72, 0.97]
  expect(await cambios(page, delgadas, fuertes, PANTORRILLAS)).toBeGreaterThan(0.1)
  expect(await cambios(page, delgadas, fuertes, TORSO)).toBeLessThan(0.002)
  expect(await cambios(page, delgadas, fuertes, PIES)).toBeLessThan(0.002)
})
