import { expect, test, type Page } from '@playwright/test'
import { abrirApp, enMexico } from './app'
import { cambios, congelar, foto, type Caja } from './ayudas'
import { mesInventado } from './datos'

const TORSO: Caja = [0.35, 0.2, 0.65, 0.48]
const vista = (page: Page) => page.evaluate(() => window.guerrero!.vistaActual())
const verEspalda = (page: Page) => page.getByRole('button', { name: 'Ver espalda' })
const verFrente = (page: Page) => page.getByRole('button', { name: 'Ver frente' })
const hastaVer = (page: Page, esperada: string) => expect.poll(() => vista(page)).toBe(esperada)

test('se da la vuelta con el botón y también al tocarlo', async ({ page }) => {
  const errores = await abrirApp(page)
  const deFrente = await foto(page)
  await verEspalda(page).click()
  await hastaVer(page, 'espalda')
  await page.waitForTimeout(600)
  expect(await cambios(page, deFrente, await foto(page), TORSO)).toBeGreaterThan(0.05)
  await expect(verFrente(page)).toBeVisible()
  await page.locator('canvas').click()
  await hastaVer(page, 'frente')
  await expect(verEspalda(page)).toBeVisible()
  expect(errores).toEqual([])
})

test('al girar conserva los niveles y el aura', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-18'), datos: mesInventado() })
  await expect.poll(() => page.evaluate(() => window.guerrero!.nivelesActuales().pecho), { timeout: 10_000 }).toBe(2)
  await expect.poll(() => page.evaluate(() => window.guerrero!.auraActual()), { timeout: 10_000 }).toBeCloseTo(0.2, 6)
  const leer = () => page.evaluate(() => ({ niveles: window.guerrero!.nivelesActuales(), aura: window.guerrero!.auraActual() }))
  const antes = await leer()
  await verEspalda(page).click()
  await hastaVer(page, 'espalda')
  expect(await leer()).toEqual(antes)
})

test('de espaldas se dibuja con el músculo que ya tenía', async ({ page }) => {
  await abrirApp(page)
  await page.waitForTimeout(1500) // la app acomoda el músculo al abrir; aquí solo cuenta lo que haga la vuelta
  const HOMBRO: Caja = [0.22, 0.2, 0.37, 0.31]
  const hombros = (nivel: number) => page.evaluate((n) => window.guerrero!.fijarNiveles({ hombros: n }, 0), nivel)
  await hombros(5)
  await verEspalda(page).click()
  await hastaVer(page, 'espalda')
  await expect.poll(() => page.evaluate(() => { const { ancho, alto } = window.guerrero!.encuadre(); return ancho / alto })).toBeCloseTo(2 / 3, 3)
  await congelar(page)
  await page.evaluate(() => window.guerrero!.fijarMovimientoReducido(true))
  const alLlegar = await foto(page)
  await hombros(5)
  expect(await cambios(page, alLlegar, await foto(page), HOMBRO)).toBeLessThan(0.001)
  await hombros(0)
  expect(await cambios(page, alLlegar, await foto(page), HOMBRO)).toBeGreaterThan(0.1)
})

test('sin el arte de la espalda, el botón no aparece', async ({ page }) => {
  await abrirApp(page, { espalda: false })
  await page.waitForTimeout(500)
  await expect(verEspalda(page)).toHaveCount(0)
  await page.locator('canvas').click()
  await page.waitForTimeout(700)
  expect(await vista(page)).toBe('frente')
})

for (const reducido of [false, true]) {
  test(reducido ? 'con movimiento reducido se funde, sin girar' : 'gira angostándose', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reducido ? 'reduce' : 'no-preference' })
    await abrirApp(page)
    const anchos = await page.evaluate(async () => {
      const boton = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Ver espalda')!
      const medidas = [window.guerrero!.encuadre().ancho]
      boton.click()
      // Hasta que termine, tarde lo que tarde; si nunca termina, la prueba se vence sola.
      do {
        await new Promise(requestAnimationFrame)
        medidas.push(window.guerrero!.encuadre().ancho)
      } while (window.guerrero!.vistaActual() !== 'espalda' || medidas.at(-1)! < medidas[0] - 0.05)
      return medidas
    })
    await hastaVer(page, 'espalda')
    const [completo] = anchos
    expect(anchos.at(-1)).toBeCloseTo(completo, 1)
    if (reducido) expect(Math.min(...anchos)).toBeCloseTo(completo, 1)
    else expect(Math.min(...anchos)).toBeLessThan(completo * 0.5)
  })
}

test('dos toques seguidos lo dejan como estaba', async ({ page }) => {
  await abrirApp(page)
  await verEspalda(page).click()
  await verFrente(page).click()
  // Las dos vueltas van en fila: primero llega a la espalda y luego regresa.
  await page.waitForFunction(() => window.guerrero!.vistaActual() === 'espalda')
  await page.waitForFunction(() => window.guerrero!.vistaActual() === 'frente')
  await page.waitForTimeout(700)
  expect(await vista(page)).toBe('frente')
  await expect(verEspalda(page)).toBeVisible()
})

test('girar muchas veces no acumula imágenes en la gráfica', async ({ page }) => {
  await page.addInitScript(() => {
    const vivas = new Set<WebGLTexture>()
    const { createTexture, deleteTexture } = WebGL2RenderingContext.prototype
    WebGL2RenderingContext.prototype.createTexture = function () {
      const textura = createTexture.call(this)
      vivas.add(textura)
      return textura
    }
    WebGL2RenderingContext.prototype.deleteTexture = function (textura) {
      if (textura) vivas.delete(textura)
      deleteTexture.call(this, textura)
    }
    // Cada imagen abierta ocupa unos 6 MB aunque su textura ya no exista.
    const abiertas = new Set<ImageBitmap>()
    const abrir = window.createImageBitmap
    window.createImageBitmap = (async (...datos: Parameters<typeof abrir>) => {
      const imagen = await abrir.apply(window, datos)
      abiertas.add(imagen)
      return imagen
    }) as typeof abrir
    const cerrar = ImageBitmap.prototype.close
    ImageBitmap.prototype.close = function () {
      abiertas.delete(this)
      cerrar.call(this)
    }
    Object.assign(window, { vivas, abiertas })
  })
  await abrirApp(page)
  const girar = (veces: number) => page.evaluate(async (veces) => {
    const guerrero = window.guerrero!
    const de = (carpeta: string) => async (archivo: string) => (await fetch(`/arte-privado/prueba/${carpeta}${archivo}`)).blob()
    for (let i = 0; i < veces; i++) {
      await guerrero.cambiarVista(de('espalda/'), 'espalda', 0)
      await new Promise(requestAnimationFrame)
      await guerrero.cambiarVista(de(''), 'frente', 0)
      await new Promise(requestAnimationFrame)
    }
    await new Promise((listo) => setTimeout(listo, 200))
    const { vivas, abiertas } = window as unknown as { vivas: Set<unknown>; abiertas: Set<unknown> }
    return { texturas: vivas.size, imagenes: abiertas.size }
  }, veces)
  const pocas = await girar(1)
  expect(pocas.imagenes).toBe(5) // las del frente, que es lo que está a la vista
  expect(await girar(9)).toEqual(pocas)
  await page.evaluate(() => window.guerrero!.destruir())
  expect(await page.evaluate(() => (window as unknown as { abiertas: Set<unknown> }).abiertas.size)).toBe(0)
})
