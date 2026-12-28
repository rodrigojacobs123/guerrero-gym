import type { Locator, Page } from '@playwright/test'
import { marcar } from '../src/datos/acciones.ts'
import { VACIO, type Guardado } from '../src/datos/tipos.ts'

/** 18:00 en México del día dado. */
export const enMexico = (fecha: string, hora = '18:00:00') => new Date(`${fecha}T${hora}-06:00`)

/** Datos con esos días marcados, cada uno en su día. */
export const conDias = (...fechas: string[]): Guardado =>
  fechas.reduce((g, fecha) => marcar(g, fecha, enMexico(fecha)), VACIO)

type Opciones = { ahora?: Date; datos?: Guardado; arte?: boolean; espalda?: boolean; arteReal?: boolean }

/**
 * Con la Mac bloqueada, WebKit no entrega toques a ninguna página. Con PANTALLA_BLOQUEADA=1 se simulan por código:
 * prueba la lógica en Safari, pero no que algo tape el botón. Antes de entregar hay que repetir sin esta variable.
 */
export function simularToques(page: Page) {
  if (!process.env.PANTALLA_BLOQUEADA || page.context().browser()?.browserType().name() !== 'webkit') return
  Object.getPrototypeOf(page.locator('body')).click = function (this: Locator) {
    return this.dispatchEvent('click')
  }
}

/** Abre la app con reloj controlado, datos inventados y el arte de prueba, nunca el real. */
export async function abrirApp(page: Page, { ahora = enMexico('2027-01-04'), datos, arte = true, espalda = true, arteReal = false }: Opciones = {}) {
  simularToques(page)
  const errores: string[] = []
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  page.on('pageerror', (e) => errores.push(String(e)))
  await page.clock.install({ time: ahora })
  if (!arteReal) await page.route('**/arte-privado/forma1/**', (r) =>
    arte && (espalda || !r.request().url().includes('/espalda/')) ? r.continue({ url: r.request().url().replace('/forma1/', '/prueba/') }) : r.fulfill({ status: 404 }))
  await page.goto('/')
  if (datos) await sembrar(page, datos)
  await page.getByRole('navigation').waitFor()
  if (arte) await page.waitForFunction(() => window.guerrero)
  return errores
}

/** Escribe los datos como si ya estuvieran en el teléfono y vuelve a abrir la app. */
export async function sembrar(page: Page, datos: Guardado) {
  await page.evaluate(async (g) => {
    const modulo = '/src/datos/almacen.ts'
    const { abrirAlmacen } = await import(/* @vite-ignore */ modulo)
    await (await abrirAlmacen()).cambiar(() => g)
  }, datos)
  await page.reload()
}

/** Desde aquí, toda escritura falla como cuando el iPhone se queda sin espacio. */
export const sinEspacio = (page: Page) => page.evaluate(() => {
  IDBObjectStore.prototype.put = () => { throw new DOMException('sin espacio', 'QuotaExceededError') }
})
