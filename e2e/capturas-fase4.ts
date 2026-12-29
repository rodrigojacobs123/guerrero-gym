// Capturas del respaldo y la simulación con el arte privado: node e2e/capturas-fase4.ts. Quedan en capturas/, fuera de git.
import { webkit } from '@playwright/test'
import { crearRespaldo } from '../src/datos/respaldo.ts'
import { abrirApp, conDias, enMexico } from './app.ts'

const navegador = await webkit.launch()
const abrir = async (width: number, height: number) => {
  const contexto = await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true })
  const page = await contexto.newPage()
  await abrirApp(page, { ahora: enMexico('2027-01-06'), datos: conDias('2027-01-04', '2027-01-05', '2027-01-06'), arteReal: true })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  return page
}
const boton = (page: Awaited<ReturnType<typeof abrir>>, name: string) => page.getByRole('button', { name, exact: true })

await Promise.all([
  (async () => {
    const page = await abrir(393, 852)
    await page.getByRole('heading', { name: 'Respaldo' }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'capturas/fase4-respaldo.png' })
    const { nombre, texto } = crearRespaldo(conDias('2027-01-03', '2027-01-04'), enMexico('2027-01-04'))
    await page.getByLabel('Restaurar un respaldo').setInputFiles({ name: nombre, mimeType: 'application/json', buffer: Buffer.from(texto) })
    await boton(page, 'Restaurar').scrollIntoViewIfNeeded()
    await page.screenshot({ path: 'capturas/fase4-restaurar.png' })
  })(),
  (async () => {
    const page = await abrir(393, 852)
    await boton(page, 'Abrir simulación').click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: 'capturas/fase4-simulacion-1.png' })
    for (let forma = 2; forma <= 6; forma++) {
      await boton(page, 'Siguiente forma').click()
      await boton(page, 'Saltar').click()
      await page.waitForFunction((f) => window.guerrero?.formaActual() === f, forma)
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `capturas/fase4-simulacion-${forma}.png` })
    }
    await boton(page, 'Récords').click()
    await page.screenshot({ path: 'capturas/fase4-simulacion-records.png' })
    await boton(page, 'Calendario').click()
    await page.screenshot({ path: 'capturas/fase4-simulacion-calendario.png' })
  })(),
  (async () => {
    const page = await abrir(375, 667)
    await boton(page, 'Abrir simulación').click()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: 'capturas/fase4-simulacion-chico.png' })
  })(),
])
await navegador.close()
