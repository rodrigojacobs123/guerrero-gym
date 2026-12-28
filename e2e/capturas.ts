// Capturas para revisar a ojo: node e2e/capturas.ts [real]. Con "real" usa el arte privado. Quedan en capturas/, fuera de git.
import { webkit } from '@playwright/test'
import { abrirApp, conDias, enMexico } from './app.ts'

const real = process.argv.includes('real')
const navegador = await webkit.launch()
const vistas = [
  { nombre: 'inicio', tamano: [393, 852], ahora: enMexico('2027-01-06'), datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-02', '2027-01-04', '2027-01-05') },
  { nombre: 'calendario', tamano: [393, 852], ahora: enMexico('2027-01-18'), datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14') },
  { nombre: 'inicio-chico', tamano: [375, 667], ahora: enMexico('2027-01-04'), datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-04') },
] as const
await Promise.all(vistas.map(async ({ nombre, tamano: [width, height], ahora, datos }) => {
  const contexto = await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true })
  const page = await contexto.newPage()
  await abrirApp(page, { ahora, datos, arteReal: real })
  await page.waitForTimeout(1200)
  if (nombre === 'calendario') await page.getByRole('button', { name: 'Calendario' }).click()
  await page.screenshot({ path: `capturas/fase2-${nombre}.png` })
  if (nombre === 'inicio') {
    await page.getByRole('button', { name: 'Hoy fui al gym' }).click()
    await page.waitForTimeout(550)
    await page.screenshot({ path: 'capturas/fase2-inicio-marcado.png' })
  }
}))
await navegador.close()
