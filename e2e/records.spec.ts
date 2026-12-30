import { expect, test } from '@playwright/test'
import { abrirApp, enMexico } from './app'
import { marcar } from '../src/datos/acciones.ts'
import { VACIO, type Guardado } from '../src/datos/tipos.ts'
import { sumarDias } from '../src/reglas/fechas.ts'
import { mesInventado } from './datos'

const abrir = async (page: Parameters<typeof abrirApp>[0], datos = mesInventado()) => {
  await abrirApp(page, { ahora: enMexico('2027-01-18'), datos })
  await page.getByRole('button', { name: 'Récords' }).click()
}

test('muestra las 8 zonas con nivel, mejora y ejercicios con base', async ({ page }) => {
  await abrir(page)
  for (const zona of ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Antebrazo', 'Trapecio', 'Piernas'])
    await expect(page.getByRole('button', { name: new RegExp(`^${zona}, nivel \\d de 5`) })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Pecho/ })).toContainText('12.5 %')
  await expect(page.getByText('Así crece tu guerrero. Toca una zona para ver su avance.')).toBeVisible()
  await page.getByRole('button', { name: /^Pecho/ }).click()
  await expect(page.getByText('1 de 2 ejercicios ya tienen base')).toBeVisible()
  await expect(page.getByText('Las semanas incumplidas le restan 1')).toBeVisible()
  await page.getByRole('button', { name: /^Antebrazo/ }).click()
  await expect(page.getByText('Tus últimas series pasaron de 15 reps: así no se puede estimar tu 1RM ni subir de nivel.')).toBeVisible()
})

test('la gráfica de un ejercicio dice el valor del punto que tocas', async ({ page }) => {
  await abrir(page)
  await page.getByLabel('Ejercicio').selectOption('Press de prueba')
  const grafica = page.getByRole('slider', { name: '1RM estimado de Press de prueba' })
  await expect(page.getByTestId('lectura')).toHaveText('85.5 kg martes 12 de enero')
  const caja = (await grafica.boundingBox())!
  await grafica.dispatchEvent('pointerdown', { clientX: caja.x + 46, clientY: caja.y + 60, pointerId: 1 })
  await expect(page.getByTestId('lectura')).toHaveText('76 kg domingo 20 de diciembre')
  await grafica.focus()
  await page.keyboard.press('End')
  await expect(page.getByTestId('lectura')).toHaveText('85.5 kg martes 12 de enero')
  await expect(page.getByText('Más peso: de 65 a 67.5 kg')).toBeVisible()
  await page.getByText('Ver como tabla').last().click()
  await expect(page.getByRole('cell', { name: '76 kg' }).first()).toBeVisible()
})

test('dominadas en reps, y una sola sesión se ve como punto', async ({ page }) => {
  await abrir(page)
  await page.getByLabel('Ejercicio').selectOption('Barra inventada')
  await expect(page.getByTestId('lectura')).toHaveText('8 reps martes 12 de enero')
  await expect(page.getByText('Más reps: de 6 a 8')).toBeVisible()
  await page.getByLabel('Ejercicio').selectOption('Aperturas inventadas')
  await expect(page.getByText('Con otra sesión verás tu avance.')).toBeVisible()
})

test('sin Excel, invita a subirlo', async ({ page }) => {
  await abrirApp(page)
  await page.getByRole('button', { name: 'Récords' }).click()
  await page.getByRole('button', { name: 'Subir mi primer Excel' }).click()
  await expect(page.getByRole('heading', { name: 'Subir Excel' })).toBeVisible()
})

const conCardio = (dias: number, g: Guardado = VACIO) => Array.from({ length: dias }, (_, i) => sumarDias('2026-12-28', i))
  .reduce((previo, fecha) => marcar(previo, fecha, enMexico(fecha), 'cardio'), g)

test('con cardio y sin Excel ya se ve el avance de las piernas', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-10'), datos: conCardio(12) })
  await page.getByRole('button', { name: 'Récords' }).click()
  await page.getByRole('button', { name: 'Piernas, nivel 1 de 5, 12 días' }).click()
  await expect(page.getByText('12 días de cardio o deporte. Faltan 8 para el nivel 2.')).toBeVisible()
  await expect(page.getByText('También crecen con tus ejercicios de pierna. Cuenta el que te dé más nivel.')).toBeVisible()
  await page.getByRole('button', { name: 'Subir mi primer Excel' }).click()
  await expect(page.getByRole('heading', { name: 'Subir Excel' })).toBeVisible()
})

test('sin cardio, Piernas dice cuánto falta y no habla de pesas', async ({ page }) => {
  await abrir(page)
  await page.getByRole('button', { name: 'Piernas, nivel 0 de 5, 0 días' }).click()
  await expect(page.getByText('0 días de cardio o deporte. Faltan 8 para el nivel 1.')).toBeVisible()
  await expect(page.getByText('Todavía no hay ejercicios con peso para esta zona.')).toHaveCount(0)
})
