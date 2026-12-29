import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { cambiarActividades } from '../src/datos/acciones.ts'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { crearRespaldo } from '../src/datos/respaldo.ts'
import type { Guardado } from '../src/datos/tipos.ts'
import { abrirApp, conDias, enMexico, sinEspacio } from './app'
import { anotados, conHabitos } from './datos'
import { conGitHubFalso } from './github'

const HOY = enMexico('2027-01-06')
const DE_HOY = conDias('2027-01-04', '2027-01-05', '2027-01-06')
const archivo = (g: Guardado, texto = crearRespaldo(g, enMexico('2027-01-04')).texto) =>
  ({ name: 'guerrero-2027-01-04.json', mimeType: 'application/json', buffer: Buffer.from(texto) })

async function abrir(page: Page, { conToken = false, datos = DE_HOY } = {}) {
  const github = await conGitHubFalso(page)
  await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true }) })
  const errores = await abrirApp(page, { ahora: HOY, datos })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  if (conToken) {
    await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
    await page.getByRole('button', { name: 'Guardar token' }).click()
    await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  }
  return { github, errores }
}
const elegir = (page: Page, g: Guardado, texto?: string) => page.getByLabel('Restaurar un respaldo').setInputFiles(archivo(g, texto))
const respaldar = (page: Page) => page.getByRole('button', { name: 'Guardar respaldo' })

test('sin menú Compartir, descarga el respaldo y no lleva el token', async ({ page }) => {
  await abrir(page, { conToken: true })
  const [descarga] = await Promise.all([page.waitForEvent('download'), respaldar(page).click()])
  expect(descarga.suggestedFilename()).toBe('guerrero-2027-01-06.json')
  const texto = await readFile(await descarga.path(), 'utf8')
  expect(Object.keys(JSON.parse(texto).archivos['datos/marcas.json'].marcas)).toEqual(['2027-01-04', '2027-01-05', '2027-01-06'])
  expect(texto).not.toContain(TOKEN_FALSO)
})

test('en el iPhone abre Compartir con el archivo, y cancelar no es un error', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => {
    const w = window as unknown as { compartidos: string[] }
    w.compartidos = []
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }: { files: File[] }) => {
      w.compartidos.push(files[0].name)
      if (w.compartidos.length > 1) throw new DOMException('', 'AbortError')
    } })
  })
  await respaldar(page).click()
  await respaldar(page).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { compartidos: string[] }).compartidos)).toEqual(['guerrero-2027-01-06.json', 'guerrero-2027-01-06.json'])
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('restaurar dice qué días se pierden, y cancelar no cambia nada', async ({ page }) => {
  const { errores } = await abrir(page)
  await elegir(page, conDias('2027-01-03', '2027-01-04'))
  await expect(page.getByText('Respaldo del lunes 4 de enero')).toBeVisible()
  await expect(page.getByText('Perderías 2 días marcados: 5 ene y 6 ene.')).toBeVisible()
  await expect(page.getByText('Volvería 1 día marcado: 3 ene.')).toBeVisible()
  await expect(page.getByText('Cuando conectes tu repositorio, se unirá con lo que haya ahí.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guardar antes lo de hoy' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByText('3/5')).toBeVisible()
  expect(errores).toEqual([])
})

test('restaurar reemplaza el teléfono y el repositorio, y al volver a abrir sigue igual', async ({ page }) => {
  const { github } = await abrir(page, { conToken: true })
  await elegir(page, conDias('2027-01-04'))
  await expect(page.getByText('También reemplaza lo que hay en tu repositorio.')).toBeVisible()
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(page.getByText('Listo. Tus datos son los del lunes 4 de enero.')).toBeVisible()
  await page.clock.runFor(3000)
  await expect.poll(() => Object.keys(github.ver('datos/marcas.json').marcas)).toEqual(['2027-01-04'])
  await expect.poll(() => github.archivos.has('datos/exports.json')).toBe(true)
  await page.reload()
  await expect(page.getByText('1/5')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hoy hice ejercicio' })).toBeEnabled()
})

test('un archivo ajeno o cortado se explica y no cambia nada', async ({ page }) => {
  await abrir(page)
  await elegir(page, DE_HOY, 'hola')
  await expect(page.getByRole('alert')).toHaveText('Ese archivo no es un respaldo de Guerrero.')
  await elegir(page, DE_HOY, archivo(DE_HOY).buffer.toString().slice(0, -30))
  await expect(page.getByRole('alert')).toHaveText('Ese respaldo está dañado o incompleto. No cambié nada.')
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByText('3/5')).toBeVisible()
})

test('sin espacio no dice que quedó restaurado', async ({ page }) => {
  await abrir(page)
  await elegir(page, conDias('2027-01-04'))
  await sinEspacio(page)
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('No pude guardar ese cambio.')
  await expect(page.getByText(/^Listo\. Tus datos/)).toHaveCount(0)
})

test('restaurar uno de antes de los hábitos dice qué se pierde, y no regresan del repositorio', async ({ page }) => {
  let datos = anotados(conHabitos(DE_HOY), 'leer', 1, '2027-01-04', '2027-01-05', '2027-01-06')
  datos = anotados(datos, 'agua', 2, '2027-01-04')
  datos = anotados(datos, 'agua', 1, '2027-01-05') // no llegó a la meta: no era un día logrado
  const { github } = await abrir(page, { conToken: true, datos })
  await expect(page.getByText('Un archivo con tus días, hábitos, entrenamientos y zonas. No incluye tu token.')).toBeVisible()
  await elegir(page, DE_HOY)
  await expect(page.getByText('Perderías 4 días logrados de tus hábitos.')).toBeVisible()
  await expect(page.getByText('Cambiarían 3 hábitos.')).toBeVisible()
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(page.getByText('Listo. Tus datos')).toBeVisible()
  await page.clock.runFor(3000)
  await expect.poll(() => github.ver('datos/habitos.json').habitos).toEqual({})
  await expect.poll(() => github.ver('datos/habitos/2027-01.json').registros).toEqual({})
  await page.reload()
  await page.getByRole('button', { name: 'Hábitos', exact: true }).click()
  await expect(page.getByText('Agrega lo que quieres mantener.')).toBeVisible()
})

test('dice si solo cambiaría la actividad de un día', async ({ page }) => {
  await abrir(page)
  await elegir(page, cambiarActividades(DE_HOY, '2027-01-05', ['cardio'], HOY))
  await expect(page.getByText('Cambiaría la actividad de 1 día: 5 ene.')).toBeVisible()
})
