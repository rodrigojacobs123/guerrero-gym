import { expect, test } from '@playwright/test'
import { abrirApp, conDias, enMexico, sinEspacio } from './app'

const hoyFui = 'Hoy fui al gym'

test('marcar hoy llena el día, sube el aura y sobrevive a recargar; deshacer lo regresa', async ({ page }) => {
  const errores = await abrirApp(page)
  await expect(page.getByText('0/5')).toBeVisible()
  const aura = () => page.evaluate(() => window.guerrero!.auraActual())
  await expect.poll(aura).toBeCloseTo(0.2, 5)
  await page.getByRole('button', { name: hoyFui }).click()
  await expect(page.getByText('Hecho')).toBeVisible()
  await expect(page.getByText('1/5')).toBeVisible()
  await expect(page.getByRole('listitem', { name: 'lunes 4 de enero, marcado' })).toBeVisible()
  await expect.poll(aura, { timeout: 8000 }).toBeCloseTo(0.25, 5)
  await page.reload()
  await expect(page.getByText('1/5')).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('0/5')).toBeVisible()
  await expect(page.getByRole('button', { name: hoyFui })).toBeVisible()
  expect(errores).toEqual([])
})

test('al pasar la medianoche ofrece el día nuevo sin recargar', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-05', '23:59:00'), datos: conDias('2027-01-04') })
  await page.getByRole('button', { name: hoyFui }).click()
  await expect(page.getByText('2/5')).toBeVisible()
  await page.clock.fastForward('02:00')
  await expect(page.getByRole('button', { name: hoyFui })).toBeVisible()
  await expect(page.getByRole('button', { name: /Marcar ayer/ })).toHaveCount(0)
})

test('marcar ayer solo aparece si ayer está sin marcar, y se puede corregir el mismo día', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-06') })
  await page.getByRole('button', { name: 'Marcar ayer, martes' }).click()
  await expect(page.getByText('1/5')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar ayer, martes' }).click()
  await expect(page.getByText('0/5')).toBeVisible()
})

test('el lunes avisa si falta el domingo para cumplir la semana pasada', async ({ page }) => {
  await abrirApp(page, { datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31') })
  await expect(page.getByText('Te falta 1 día para cumplir la semana pasada. Marca el domingo hoy, si fuiste.')).toBeVisible()
  await page.getByRole('button', { name: 'Marcar ayer, domingo' }).click()
  await expect(page.getByText('Te falta 1 día')).toHaveCount(0)
  await expect(page.getByText('1 semana de racha')).toBeVisible()
  await expect(page.getByText('1 de 4 puntos para Chispa')).toBeVisible()
})

for (const [width, height] of [[375, 667], [393, 852]]) {
  test(`todo cabe y se alcanza con el pulgar en ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await abrirApp(page, { datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31') })
    for (const boton of await page.getByRole('button').all()) {
      const caja = (await boton.boundingBox())!
      expect(caja.height).toBeGreaterThanOrEqual(48)
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(width)
      expect(caja.y + caja.height).toBeLessThanOrEqual(height)
    }
    expect((await page.getByRole('button', { name: hoyFui }).boundingBox())!.y).toBeGreaterThan(height / 2)
    expect((await page.locator('canvas').boundingBox())!.height).toBeGreaterThan(height * 0.32)
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, height])
  })
}

test('sin arte, el botón y los datos funcionan', async ({ page }) => {
  await abrirApp(page, { arte: false })
  await expect(page.getByText('Aún no está el arte de tu guerrero.')).toBeVisible()
  await page.getByRole('button', { name: hoyFui }).click()
  await expect(page.getByText('1/5')).toBeVisible()
})

test('la isla dinámica no tapa al guerrero ni el nombre de la forma', async ({ page }) => {
  await abrirApp(page)
  await page.addStyleTag({ content: ':root { --seguro-arriba: 59px !important; --seguro-abajo: 34px !important }' })
  await expect.poll(async () => (await page.locator('canvas').boundingBox())!.y).toBeGreaterThanOrEqual(59)
  expect((await page.getByRole('heading', { name: 'Despertar' }).boundingBox())!.y).toBeGreaterThanOrEqual(59)
  const barra = (await page.getByRole('button', { name: 'Calendario' }).boundingBox())!
  expect(barra.y + barra.height).toBeLessThanOrEqual(852 - 34)
})

test('si no se puede guardar la marca, lo dice en vez de quedarse callado', async ({ page }) => {
  await abrirApp(page)
  await sinEspacio(page)
  await page.getByRole('button', { name: 'Hoy fui al gym' }).click()
  await expect(page.getByRole('alert')).toContainText('No pude guardar ese cambio')
  await expect(page.getByRole('button', { name: 'Hoy fui al gym' })).toBeVisible()
})
