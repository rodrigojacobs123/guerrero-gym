// Capturas de Subir con un Excel inventado. Quedan en capturas/, fuera de git.
import { webkit } from '@playwright/test'
import { asignarZona } from '../src/datos/acciones.ts'
import { VACIO } from '../src/datos/tipos.ts'
import { excel } from '../src/excel/fabricar.ts'
import { abrirApp, enMexico } from './app.ts'

const navegador = await webkit.launch()
const page = await (await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
const ahora = enMexico('2027-01-11')
await abrirApp(page, { ahora, datos: asignarZona(VACIO, 'Press de prueba', 'pecho', ahora) })
await page.getByRole('button', { name: 'Subir', exact: true }).click()
const foto = (nombre: string) => page.screenshot({ path: `capturas/fase2-subir-${nombre}.png` })
await foto('elegir')
const archivo = async (nombre: string, creado: string, ...dias: [string, number, string?][]) => ({
  name: nombre, mimeType: '', buffer: Buffer.from(await (await excel(dias.map(([f, kg, e = 'Press de prueba']) => ({
    Date: new Date(`${f}T00:00:00Z`), Exercise: e, 'Set Type': 'Standard Set', 'Weight (kg)': kg, Reps: 8,
  })), { creado })).arrayBuffer()),
})
await page.getByLabel('Elegir archivos').setInputFiles([
  await archivo('a.xlsx', '2027-01-06T20:00:00', ['2026-12-20', 60], ['2026-12-22', 60], ['2026-12-24', 60], ['2026-12-28', 62], ['2026-12-29', 62], ['2027-01-05', 64]),
  { name: 'notas.xlsx', mimeType: '', buffer: Buffer.from('x') },
  await archivo('b.xlsx', '2027-01-10T20:00:00', ['2026-12-28', 62], ['2026-12-29', 62], ['2027-01-04', 70], ['2027-01-07', 20, 'Curl inventado']),
])
await page.getByText('Revisa antes de guardar').waitFor()
await foto('revisar')
await page.getByLabel('Conservar').click()
await page.getByLabel('Curl inventado').selectOption('Bíceps')
await page.getByRole('button', { name: 'Guardar cambios' }).click()
await page.getByText('Guardado').waitFor()
await foto('resumen')
await navegador.close()
