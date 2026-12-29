import { mkdir } from 'node:fs/promises'
import { chromium, type Page } from '@playwright/test'
import { quitarHabito, cambiarMeta } from '../src/datos/habitos.ts'
import { abrirApp, conDias, enMexico } from './app.ts'
import { anotados, conHabitos } from './datos.ts'

/** Capturas de la entrega D con hábitos inventados y el arte de prueba. */
await mkdir('capturas', { recursive: true })
let datos = conHabitos(conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-04', '2027-01-06'))
datos = anotados(datos, 'leer', 1, '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-04', '2027-01-06')
datos = anotados(datos, 'agua', 2, '2026-12-28', '2026-12-29', '2027-01-04', '2027-01-05')
datos = anotados(datos, 'agua', 1.5, '2027-01-07')
datos = anotados(datos, 'refresco', 1, '2027-01-04', '2027-01-05')
const conCambios = cambiarMeta(quitarHabito(datos, 'refresco', enMexico('2027-01-07')), 'leer', { dias: 5 }, enMexico('2027-01-07'))

const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const vistas: [string, typeof datos, (p: Page) => Promise<void>][] = [
  ['inicio', datos, async () => {}],
  ['habitos', datos, (p) => boton(p, 'Hábitos').click()],
  ['anotar', datos, async (p) => { await boton(p, 'Hábitos').click(); await boton(p, 'Anotar, Agua').click() }],
  ['cambios', conCambios, (p) => boton(p, 'Hábitos').click()],
  ['nuevo', datos, async (p) => {
    await boton(p, 'Hábitos').click()
    await boton(p, 'Agregar hábito').click()
    await p.getByLabel('Nombre').fill('Meditar')
    await p.getByRole('radio', { name: 'Con cantidad' }).check()
  }],
  ['calendario', datos, (p) => boton(p, 'Calendario').click()],
]
const navegador = await chromium.launch()
for (const [ancho, alto] of [[402, 874], [375, 667]]) {
  await Promise.all(vistas.map(async ([nombre, d, ir]) => {
    const contexto = await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width: ancho, height: alto }, deviceScaleFactor: 1.5, hasTouch: true })
    const page = await contexto.newPage()
    await abrirApp(page, { ahora: enMexico('2027-01-07'), datos: d })
    await ir(page)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `capturas/entregaD-${nombre}-${ancho}.png` })
    await contexto.close()
  }))
}
await navegador.close()
