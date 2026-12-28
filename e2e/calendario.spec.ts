import { expect, test } from '@playwright/test'
import { abrirApp, conDias, enMexico } from './app'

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
