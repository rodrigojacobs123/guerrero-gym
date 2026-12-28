import { expect, test } from '@playwright/test'
import { abrir, cambios, congelar, foto, type Caja } from './ayudas'

const CABEZA: Caja = [0.4, 0.03, 0.6, 0.175]
const HOMBRO: Caja = [0.22, 0.2, 0.37, 0.31]
const COSTADO: Caja = [0.31, 0.33, 0.42, 0.43]
const PIERNAS: Caja = [0.3, 0.55, 0.7, 0.95]

test('se dibuja sin errores y respira', async ({ page }) => {
  const errores = await abrir(page)
  const antes = await foto(page)
  await page.waitForTimeout(1500)
  expect(await cambios(page, antes, await foto(page), [0.3, 0.2, 0.7, 0.5])).toBeGreaterThan(0.002)
  expect(errores).toEqual([])
})

test('subir hombros ensancha solo esa zona', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const antes = await foto(page)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ hombros: 5 }, 0))
  const despues = await foto(page)
  expect(await cambios(page, antes, despues, HOMBRO)).toBeGreaterThan(0.1)
  expect(await cambios(page, antes, despues, CABEZA)).toBe(0)
  expect(await cambios(page, antes, despues, PIERNAS)).toBe(0)
})

test('subir espalda ensancha el costado sin tocar la cabeza', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const antes = await foto(page)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ espalda: 5 }, 0))
  const despues = await foto(page)
  expect(await cambios(page, antes, despues, COSTADO)).toBeGreaterThan(0.1)
  expect(await cambios(page, antes, despues, CABEZA)).toBe(0)
})

test('si falta una capa, dice cuál', async ({ page }) => {
  await page.route('**/arte-privado/**/musculoso.webp', (r) => r.fulfill({ status: 404 }))
  await page.goto('/?forma=prueba')
  await expect(page.getByRole('alert')).toContainText('Falta la imagen musculoso.webp')
})

test('subir una zona a media transición no detiene a las otras', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ hombros: 5 }, 1))
  await page.waitForTimeout(300)
  await page.evaluate(() => window.guerrero!.fijarNiveles({ espalda: 3 }, 0.4))
  await expect.poll(() => page.evaluate(() => window.guerrero!.nivelesActuales())).toEqual({ hombros: 5, espalda: 3 })
})

test('si el teléfono no puede dibujar, lo dice', async ({ page }) => {
  await page.addInitScript(() => {
    for (const Lienzo of [HTMLCanvasElement, OffscreenCanvas]) {
      const original = Lienzo.prototype.getContext as (tipo: string, ...resto: unknown[]) => unknown
      Lienzo.prototype.getContext = function (this: unknown, tipo: string, ...resto: unknown[]) {
        return tipo.startsWith('webgl') ? null : original.call(this, tipo, ...resto)
      } as never
    }
  })
  await page.goto('/?forma=prueba')
  await expect(page.getByRole('alert')).toHaveText('Este teléfono no pudo dibujar a tu guerrero.')
})

test('en pausa vuelve a verse al recuperar la gráfica', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const antes = await foto(page)
  await page.evaluate(async () => {
    const lienzo = document.querySelector('canvas')!
    const grafica = lienzo.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    const espera = (evento: string) => new Promise((listo) => lienzo.addEventListener(evento, listo, { once: true }))
    const perdida = espera('webglcontextlost')
    grafica.loseContext()
    await perdida
    await new Promise((listo) => setTimeout(listo, 100))
    const vuelta = espera('webglcontextrestored')
    grafica.restoreContext()
    await vuelta
  })
  await page.waitForTimeout(300)
  expect(await cambios(page, antes, await foto(page), [0.2, 0.02, 0.8, 0.98])).toBeLessThan(0.01)
})

test('se dibuja con imágenes guardadas en el teléfono', async ({ page }) => {
  await abrir(page)
  const niveles = await page.evaluate(async () => {
    const modulo = '/src/guerrero/Guerrero.ts'
    const { Guerrero } = await import(/* @vite-ignore */ modulo)
    const caja = document.createElement('div')
    caja.style.cssText = 'width:300px;height:400px'
    document.body.append(caja)
    const guardada = async (archivo: string) =>
      (await fetch(`/arte-privado/prueba/${archivo}`)).blob()
    const otro = await Guerrero.crear(caja, { fuente: guardada, vista: 'frente' })
    otro.fijarNiveles({ hombros: 2 }, 0)
    const leidos = otro.nivelesActuales()
    otro.destruir()
    return leidos
  })
  expect(niveles).toEqual({ hombros: 2 })
})
