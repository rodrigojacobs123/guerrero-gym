import { expect, test, type Page } from '@playwright/test'
import { asignarZona, confirmarDiasPrevios } from '../src/datos/acciones.ts'
import { VACIO } from '../src/datos/tipos.ts'
import { excel } from '../src/excel/fabricar.ts'
import { abrirApp, enMexico, sinEspacio } from './app'

const PRESS = 'Press de prueba'
const lunes = enMexico('2027-01-11')
const listo = confirmarDiasPrevios(asignarZona(VACIO, PRESS, 'pecho', lunes), [], lunes)

type Dia = [fecha: string, peso: number, reps: number, ejercicio?: string]
async function archivo(nombre: string, creado: string, ...dias: Dia[]) {
  const filas = dias.map(([fecha, peso, reps, ejercicio = PRESS]) => ({
    Date: new Date(`${fecha}T00:00:00Z`), Workout: 'Prueba', Exercise: ejercicio, 'Set Type': 'Standard Set', 'Weight (kg)': peso, Reps: reps,
  }))
  return { name: nombre, mimeType: '', buffer: Buffer.from(await (await excel(filas, { creado })).arrayBuffer()) }
}
const elegir = (page: Page, ...archivos: Awaited<ReturnType<typeof archivo>>[]) =>
  page.getByLabel('Elegir archivos').setInputFiles(archivos)
const abrirSubir = async (page: Page, datos = listo) => {
  await abrirApp(page, { ahora: lunes, datos })
  await page.getByRole('button', { name: 'Subir', exact: true }).click()
}
const base: Dia[] = [['2026-12-20', 60, 8], ['2026-12-22', 60, 8], ['2026-12-24', 60, 8]]

test('cargar muestra récords y niveles; repetir el archivo no cambia nada', async ({ page }) => {
  await abrirSubir(page)
  const uno = await archivo('uno.xlsx', '2027-01-10T20:00:00', ...base, ['2027-01-05', 70, 8])
  await elegir(page, uno)
  await expect(page.getByText('4 días nuevos')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('heading', { name: '2 récords nuevos' })).toBeVisible()
  await expect(page.getByText('Más peso: de 60 a 70 kg')).toBeVisible()
  // De 60 a 70 kg es 16.7 %, nivel 3; las dos semanas sin marcar restan 2.
  await expect(page.getByText('Pecho sube de nivel 0 a 1')).toBeVisible()
  await page.getByRole('button', { name: 'Subir otro' }).click()
  await elegir(page, uno)
  await expect(page.getByText('Ya tenías todo lo que trae este archivo.')).toBeVisible()
})

test('un ejercicio desconocido pide su zona antes de guardar', async ({ page }) => {
  await abrirSubir(page)
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2027-01-05', 20, 8, 'Movimiento inventado']))
  const guardar = page.getByRole('button', { name: 'Guardar cambios' })
  await expect(guardar).toBeDisabled()
  await expect(page.getByText('Sugerido por su nombre')).toHaveCount(0)
  const zona = page.getByLabel('Movimiento inventado')
  await expect(zona.getByRole('option', { name: 'Abdomen u otro (sin zona)' })).toBeAttached()
  await zona.selectOption('Bíceps')
  await guardar.click()
  await expect(page.getByRole('heading', { name: 'Guardado' })).toBeVisible()
})

test('si el nombre delata el músculo lo sugiere, y se puede aceptar o corregir', async ({ page }) => {
  await abrirSubir(page)
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00',
    ['2027-01-05', 60, 8, 'Sentadilla inventada'], ['2027-01-05', 20, 8, 'Curl inventado'], ['2027-01-05', 10, 8, 'Movimiento inventado']))
  const sugeridos = page.getByText('Sugerido por su nombre')
  await expect(page.getByLabel('Sentadilla inventada')).toHaveValue('piernas')
  await expect(page.getByLabel('Curl inventado')).toHaveValue('biceps')
  await expect(sugeridos).toHaveCount(2)
  await expect(page.getByText('Te falta responder 1.')).toBeVisible()

  await page.getByLabel('Curl inventado').selectOption('Antebrazo')
  await expect(sugeridos).toHaveCount(1)
  await page.getByLabel('Movimiento inventado').selectOption('Abdomen u otro (sin zona)')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado' })).toBeVisible()

  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByText(/^Zonas de tus/).click()
  await expect(page.getByLabel('Sentadilla inventada')).toHaveValue('piernas')
  await expect(page.getByLabel('Curl inventado')).toHaveValue('antebrazo')
  await expect(page.getByLabel('Movimiento inventado')).toHaveValue('ninguna')
  await expect(page.getByText('Sugerido por su nombre')).toHaveCount(0)
})

test('un día que ya no aparece pregunta qué hacer, y no vuelve a preguntar', async ({ page }) => {
  await abrirSubir(page)
  await elegir(page, await archivo('uno.xlsx', '2027-01-06T20:00:00', ['2027-01-04', 60, 8], ['2027-01-05', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.getByRole('button', { name: 'Subir otro' }).click()
  const dos = await archivo('dos.xlsx', '2027-01-10T20:00:00', ['2027-01-04', 60, 8], ['2027-01-07', 60, 8])
  await elegir(page, dos)
  const pregunta = page.getByRole('group', { name: /martes 5 de enero.*¿Lo borro o lo conservo\?/ })
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled()
  await pregunta.getByLabel('Conservar').click()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.getByRole('button', { name: 'Subir otro' }).click()
  await elegir(page, dos)
  await expect(page.getByText('Ya tenías todo lo que trae este archivo.')).toBeVisible()
})

test('un archivo malo dice su nombre y su problema, y los buenos se pueden guardar', async ({ page }) => {
  await abrirSubir(page)
  await elegir(page,
    await archivo('uno.xlsx', '2027-01-06T20:00:00', ['2027-01-04', 60, 8]),
    { name: 'malo.xlsx', mimeType: '', buffer: Buffer.from('no soy un excel') },
    await archivo('dos.xlsx', '2027-01-10T20:00:00', ['2027-01-07', 60, 8], ['2027-01-04', 60, 8]))
  await expect(page.getByRole('alert')).toContainText('malo.xlsx')
  await expect(page.getByRole('alert')).toContainText('Este archivo no es un Excel (.xlsx). Exporta de nuevo desde MacroFactor.')
  await expect(page.getByText('2 días nuevos')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled()
})

test('cancelar no cambia nada', async ({ page }) => {
  await abrirSubir(page)
  const uno = await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2027-01-05', 60, 8])
  await elegir(page, uno)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await elegir(page, uno)
  await expect(page.getByText('1 día nuevo')).toBeVisible()
})

test('el primer uso propone los días del Excel, deja corregirlos y solo pasa una vez', async ({ page }) => {
  await abrirSubir(page, asignarZona(VACIO, PRESS, 'pecho', lunes))
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ...base,
    ['2026-12-28', 60, 8], ['2026-12-29', 65, 8], ['2027-01-05', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Tu guerrero sigue igual')).toBeVisible() // 8.3 % es nivel 2, menos 2 semanas sin marcar
  await expect(page.getByRole('heading', { name: '¿Qué días fuiste al gym?' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar 3 días' })).toBeVisible()
  await page.getByRole('button', { name: 'martes 29 de diciembre' }).click()
  await page.getByRole('button', { name: 'miércoles 6 de enero' }).click()
  await page.getByRole('button', { name: 'jueves 7 de enero' }).click()
  for (const dia of ['viernes 8', 'sábado 9']) await page.getByRole('button', { name: `${dia} de enero` }).click()
  await page.getByRole('button', { name: 'Confirmar 6 días' }).click()
  await expect(page.getByText('Días confirmados')).toBeVisible()
  // La segunda semana ya tiene 5 días: recupera lo que restó la primera y se ve el nivel 2 completo.
  await expect(page.getByText('Pecho sube de nivel 0 a 2')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Calendario' }).click()
  await expect(page.getByRole('cell', { name: /, marcado$/ })).toHaveCount(6)
  await page.getByRole('button', { name: 'Subir', exact: true }).click()
  await expect(page.getByRole('heading', { name: '¿Qué días fuiste al gym?' })).toHaveCount(0)
})

test('sin token ni zonas, primero sugiere conectar el repositorio', async ({ page }) => {
  await abrirSubir(page, VACIO)
  await expect(page.getByText('Conecta primero tu repositorio: ahí están las zonas de tus ejercicios.')).toBeVisible()
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2027-01-05', 60, 8]))
  await expect(page.getByRole('heading', { name: 'Falta tu tabla de zonas' })).toBeVisible()
  await expect(page.getByLabel(PRESS)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Elegir 1 zona a mano' }).click()
  await page.getByLabel(PRESS).selectOption('Pecho')
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Conectar repositorio' }).click()
  await expect(page.getByLabel('Token de GitHub')).toBeVisible()
})

test('un Excel anterior al inicio no gasta la confirmación de días previos', async ({ page }) => {
  await abrirSubir(page, asignarZona(VACIO, PRESS, 'pecho', lunes))
  const pregunta = page.getByRole('heading', { name: '¿Qué días fuiste al gym?' })
  await elegir(page, await archivo('viejo.xlsx', '2026-12-07T16:00:00', ['2026-12-01', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('heading', { name: 'Guardado' })).toBeVisible()
  await page.getByRole('button', { name: 'Subir otro' }).click()
  await expect(page.getByText('Tu último Excel es del 7 de diciembre.')).toBeVisible()
  await expect(pregunta).toHaveCount(0)
  await elegir(page, await archivo('nuevo.xlsx', '2027-01-10T20:00:00', ['2026-12-28', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(pregunta).toBeVisible()
})

test('confirmar cero días previos pide un segundo toque', async ({ page }) => {
  await abrirSubir(page, asignarZona(VACIO, PRESS, 'pecho', lunes))
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2026-12-28', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.getByRole('button', { name: 'lunes 28 de diciembre' }).click()
  await page.getByRole('button', { name: 'Confirmar 0 días' }).click()
  await expect(page.getByText('Días confirmados')).toHaveCount(0)
  await page.getByRole('button', { name: 'Sí, no fui ningún día' }).click()
  await expect(page.getByText('Días confirmados')).toBeVisible()
})

test('los días previos se pueden corregir ese mismo día', async ({ page }) => {
  await abrirSubir(page, asignarZona(VACIO, PRESS, 'pecho', lunes))
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2026-12-28', 60, 8], ['2026-12-29', 60, 8]))
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await page.getByRole('button', { name: 'Confirmar 2 días' }).click()
  await page.getByRole('button', { name: 'Corregir días previos' }).click()
  await expect(page.getByRole('button', { name: 'lunes 28 de diciembre' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'lunes 28 de diciembre' }).click()
  await page.getByRole('button', { name: 'Confirmar 1 día' }).click()
  await page.getByRole('button', { name: 'Calendario' }).click()
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(page.getByRole('cell', { name: /, marcado$/ })).toHaveCount(1)
})

test('si el teléfono no puede guardar, lo dice y no finge que guardó', async ({ page }) => {
  await abrirSubir(page)
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00', ['2027-01-05', 60, 8]))
  await sinEspacio(page)
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('alert')).toContainText('No pude guardar ese cambio')
  await expect(page.getByRole('heading', { name: 'Guardado' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled()
})

test('un ejercicio de pierna se asigna a Piernas y sube su nivel', async ({ page }) => {
  await abrirSubir(page)
  const pierna = (fecha: string, peso: number): Dia => [fecha, peso, 8, 'Sentadilla inventada']
  await elegir(page, await archivo('uno.xlsx', '2027-01-10T20:00:00',
    pierna('2026-12-20', 60), pierna('2026-12-22', 60), pierna('2026-12-24', 60), pierna('2027-01-05', 70)))
  await page.getByLabel('Sentadilla inventada').selectOption('Piernas')
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Piernas sube de nivel 0 a 1')).toBeVisible()
})
