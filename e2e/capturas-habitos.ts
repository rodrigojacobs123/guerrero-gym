import { mkdir } from 'node:fs/promises'
import { chromium, type Page } from '@playwright/test'
import { crearRespaldo } from '../src/datos/respaldo.ts'
import { quitarHabito, cambiarMeta } from '../src/datos/habitos.ts'
import { abrirApp, conDias, enMexico, hacerEjercicio } from './app.ts'
import { anotados, conHabitos } from './datos.ts'

/** Capturas de la entrega D con hábitos inventados y el arte de privado/. No se suben. */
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
  ['opciones', datos, (p) => boton(p, 'Hoy hice ejercicio').click()],
  ['hecho', datos, async (p) => { await hacerEjercicio(p, 'Cardio'); await hacerEjercicio(p, 'Gym', 'Agregar') }],
  ['vacia', conDias('2027-01-04', '2027-01-06'), (p) => boton(p, 'Hábitos').click()],
  ['editar', datos, async (p) => { await boton(p, 'Hábitos').click(); await boton(p, 'Editar Leer').click() }],
  ['habitos', datos, (p) => boton(p, 'Hábitos').click()],
  ['anotar', datos, async (p) => { await boton(p, 'Hábitos').click(); await boton(p, 'Anotar, Agua').click() }],
  ['cambios', conCambios, (p) => boton(p, 'Hábitos').click()],
  ['nuevo', datos, async (p) => {
    await boton(p, 'Hábitos').click()
    await boton(p, 'Agregar hábito').click()
    await p.getByLabel('Nombre').fill('Meditar')
    await p.getByRole('radio', { name: 'Con cantidad' }).check()
  }],
  ['calendario', datos, async (p) => {
    await boton(p, 'Calendario').click()
    await p.getByRole('button', { name: /^Semana del lunes 28 de diciembre/ }).click()
  }],
  ['restaurar', datos, async (p) => {
    await boton(p, 'Ajustes').click()
    await p.getByLabel('Restaurar un respaldo').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(crearRespaldo(conDias('2026-12-28', '2026-12-29', '2027-01-04'), enMexico('2027-01-04')).texto) })
    await p.getByText('Respaldo del lunes').scrollIntoViewIfNeeded()
  }],
]
const navegador = await chromium.launch()
for (const [ancho, alto] of [[402, 874], [375, 667]]) for (let i = 0; i < vistas.length; i += 4) {
  await Promise.all(vistas.slice(i, i + 4).map(async ([nombre, d, ir]) => {
    const contexto = await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width: ancho, height: alto }, deviceScaleFactor: 1.5, hasTouch: true })
    const page = await contexto.newPage()
    await abrirApp(page, { ahora: enMexico('2027-01-07'), datos: d, arteReal: true })
    await ir(page)
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `capturas/entregaD-${nombre}-${ancho}.png` })
    await contexto.close()
  }))
}
await navegador.close()
