import { expect, test } from '@playwright/test'
import { quitarHabito } from '../src/datos/habitos.ts'
import { abrirApp, conDias, enMexico, sembrar } from './app'
import { anotados, conHabitos } from './datos'

// Semana 1: 5 días. Semana 2: 3. Semana 3: 4, sin el domingo, así que el lunes 18 sigue pendiente.
const datos = conDias(
  '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-01', '2027-01-02',
  '2027-01-04', '2027-01-05', '2027-01-06',
  '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14',
  '2027-01-18',
)

test.beforeEach(async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-18'), datos })
  await page.getByRole('button', { name: 'Calendario' }).click()
})

test('muestra el mes actual y dice cómo va cada semana', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Enero de 2027' })).toBeVisible()
  await expect(page.locator('.inicio h1')).toBeHidden()
  const semanas = page.getByRole('row')
  await expect(semanas.nth(1)).toContainText('Cumplida')
  await expect(semanas.nth(1)).toContainText('5/5')
  await expect(semanas.nth(2)).toContainText('Incumplida')
  await expect(semanas.nth(3)).toContainText('Pendiente')
  await expect(semanas.nth(4)).toContainText('En curso')
  await expect(semanas.nth(4)).toContainText('1/5')
  await expect(page.getByRole('columnheader').first()).toHaveText('L')
  await expect(page.getByRole('cell', { name: 'miércoles 6 de enero, marcado' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'jueves 7 de enero, sin marcar' })).toBeVisible()
})

test('muestra racha actual y mejor racha', async ({ page }) => {
  await expect(page.getByRole('heading', { name: '0 semanas de racha' })).toBeVisible()
  await expect(page.getByText('Tu mejor racha: 1 semana')).toBeVisible()
})

test('se mueve entre diciembre de 2026 y el mes actual, y no más allá', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Mes siguiente' })).toBeDisabled()
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(page.getByRole('heading', { name: 'Diciembre de 2026' })).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(2) // encabezado y la única semana desde el inicio
  await expect(page.getByRole('button', { name: 'Mes anterior' })).toBeDisabled()
  await page.getByRole('button', { name: 'Mes siguiente' }).click()
  await expect(page.getByRole('heading', { name: 'Enero de 2027' })).toBeVisible()
})

test('tocar una semana dice qué se cumplió y qué falló', async ({ page }) => {
  let conLeer = conHabitos(datos)
  conLeer = anotados(conLeer, 'leer', 1, '2026-12-28', '2026-12-29', '2026-12-30')
  conLeer = anotados(conLeer, 'agua', 2, '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03')
  conLeer = anotados(conLeer, 'refresco', 1, '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01')
  await sembrar(page, quitarHabito(conLeer, 'leer', enMexico('2027-01-13')))
  await page.getByRole('button', { name: 'Calendario' }).click()

  const detalle = page.getByRole('region', { name: 'Semana del lunes 18 de enero' })
  await expect(detalle).toContainText('Ejercicio1/5')
  await expect(detalle).toContainText('Agua0/7')
  await expect(detalle).not.toContainText('Leer')
  await page.getByRole('button', { name: 'Semana del lunes 28 de diciembre, 5 de 5, Incumplida' }).click()
  const primera = page.getByRole('region', { name: 'Semana del lunes 28 de diciembre' })
  await expect(primera).toContainText('Leer3/4')
  await expect(primera).toContainText('Falló: Leer (3 de 4).')
  await expect(detalle).toHaveCount(0)
})

test('corrige la actividad dentro de su plazo, y la de una marca vieja una sola vez', async ({ page }) => {
  const viejos = structuredClone(datos)
  delete viejos.marcas['2026-12-28'].actividades
  await sembrar(page, viejos)
  await page.getByRole('button', { name: 'Calendario' }).click()
  const corregir = async (dia: string, ...actividades: string[]) => {
    await page.getByRole('button', { name: `Corregir ${dia}` }).click()
    for (const name of ['Gym', 'Cardio', 'Otro deporte']) await page.getByRole('checkbox', { name }).setChecked(actividades.includes(name))
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  }
  await corregir('lunes 18 de enero', 'Cardio', 'Otro deporte')
  await expect(page.getByRole('region', { name: 'Semana del lunes 18 de enero' })).toContainText('lunes 18cardio y otro deporte')

  await page.getByRole('button', { name: /^Semana del lunes 4 de enero/ }).click()
  await expect(page.getByRole('region', { name: 'Semana del lunes 4 de enero' })).toContainText('martes 5gym')
  await expect(page.getByRole('button', { name: /^Corregir/ })).toHaveCount(0)

  await page.getByRole('button', { name: /^Semana del lunes 28 de diciembre/ }).click()
  await expect(page.getByRole('button', { name: /^Corregir/ })).toHaveCount(1)
  await corregir('lunes 28 de diciembre', 'Cardio')
  await expect(page.getByRole('region', { name: 'Semana del lunes 28 de diciembre' })).toContainText('lunes 28cardio')
  await expect(page.getByRole('button', { name: /^Corregir/ })).toHaveCount(0)
})

test('un día no puede quedarse sin actividad', async ({ page }) => {
  await page.getByRole('button', { name: 'Corregir lunes 18 de enero' }).click()
  await page.getByRole('checkbox', { name: 'Gym' }).uncheck()
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('region', { name: 'Semana del lunes 18 de enero' })).toContainText('lunes 18gym')
})

test('el detalle cabe en un iPhone chico y sus controles se alcanzan', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.getByRole('button', { name: 'Corregir lunes 18 de enero' }).click()
  for (const control of await page.getByRole('button').all()) {
    const caja = (await control.boundingBox())!
    expect(caja.height).toBeGreaterThanOrEqual(44)
    expect(caja.x + caja.width).toBeLessThanOrEqual(375)
  }
  expect(await page.locator('.pantalla').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
})
