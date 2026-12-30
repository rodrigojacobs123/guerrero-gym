import { expect, test, type Page } from '@playwright/test'
import { abrir, cambios, congelar, foto, type Caja } from './ayudas'

const TODO: Caja = [0.13, 0.01, 0.87, 0.99]

declare global {
  interface Window {
    extension?: WEBGL_lose_context
  }
}

async function azul(page: Page, dato: string, caja?: Caja) {
  return page.evaluate(async ({ dato, caja }) => {
    const bytes = Uint8Array.from(atob(dato), (c) => c.charCodeAt(0))
    const mapa = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
    const lienzo = new OffscreenCanvas(mapa.width, mapa.height)
    const ctx = lienzo.getContext('2d')!
    ctx.drawImage(mapa, 0, 0)
    const k = mapa.width / document.querySelector('canvas')!.clientWidth
    const marco = window.guerrero!.encuadre()
    const [x0, y0, x1, y1] = caja
      ? [
          (marco.x + caja[0] * marco.ancho) * k,
          (marco.y + caja[1] * marco.alto) * k,
          (marco.x + caja[2] * marco.ancho) * k,
          (marco.y + caja[3] * marco.alto) * k,
        ].map(Math.round)
      : [0, 0, mapa.width, mapa.height]
    const { data } = ctx.getImageData(x0, y0, x1 - x0, y1 - y0)
    let suma = 0
    for (let i = 0; i < data.length; i += 4) suma += Math.max(0, data[i + 2] - data[i])
    return suma / (data.length / 4)
  }, { dato, caja })
}

test('más intensidad da más luz azul', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const luz = async (intensidad: number) => {
    await page.evaluate((i) => window.guerrero!.fijarAura(i), intensidad)
    return azul(page, await foto(page))
  }
  const [nada, poca, mucha] = [await luz(0), await luz(0.2), await luz(1)]
  expect(poca).toBeGreaterThan(nada + 0.5)
  expect(mucha).toBeGreaterThan(poca * 1.5)
})

test('los rayos se ven solo si se encienden', async ({ page }) => {
  await abrir(page)
  await page.evaluate(() => window.guerrero!.fijarRayos(true))
  await expect.poll(() => page.evaluate(() => window.guerrero!.visibles().rayos)).toBe(true)
  await page.evaluate(() => window.guerrero!.fijarRayos(false))
  expect(await page.evaluate(() => window.guerrero!.visibles().rayos)).toBe(false)
})

test('movimiento reducido quita partículas y rayos, y los devuelve', async ({ page }) => {
  await abrir(page)
  const ver = (reducido: boolean) =>
    page.evaluate((r) => {
      window.guerrero!.fijarRayos(true)
      window.guerrero!.fijarMovimientoReducido(r)
      return window.guerrero!.visibles()
    }, reducido)
  expect(await ver(true)).toEqual({ particulas: false, rayos: false })
  expect(await ver(false)).toEqual({ particulas: true, rayos: true })
})

test('cada forma se distingue de la anterior aun quieta, sin rayos ni partículas', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const verForma = async (forma: number) => {
    await page.evaluate((f) => {
      window.guerrero!.fijarMovimientoReducido(true)
      window.guerrero!.fijarAura(0.7)
      window.guerrero!.fijarForma(f as 1)
    }, forma)
    return foto(page)
  }
  const primera = await verForma(1)
  let anterior = primera
  for (let forma = 2; forma <= 6; forma++) {
    const actual = await verForma(forma)
    expect(await cambios(page, anterior, actual, TODO), `forma ${forma}`).toBeGreaterThan(0.05)
    anterior = actual
  }
  // Regresar a la primera no deja nada de las demás.
  expect(await cambios(page, primera, await verForma(1), TODO)).toBeLessThan(0.001)
})

for (const forma of [4, 6] as const) test(`del azul al dorado no deja manchas grises en la forma ${forma}`, async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const ver = (aura: number, segundo: number, forma: 1 | 4 | 6) =>
    page.evaluate(({ aura, segundo, forma }) => {
      window.guerrero!.fijarMovimientoReducido(true)
      window.guerrero!.fijarForma(forma)
      window.guerrero!.fijarAura(aura)
      Object.assign(window.guerrero!, { tiempo: segundo, tiempoEfectos: segundo })
    }, { aura, segundo, forma }).then(() => foto(page))
  const manchas = (dato: string, sinAura: string) =>
    page.evaluate(async (datos) => {
      const [a, fondo] = await Promise.all(datos.map(async (dato) => {
        const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${dato}`)).blob())
        const ctx = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!
        ctx.drawImage(mapa, 0, 0)
        return ctx.getImageData(0, 0, mapa.width, mapa.height)
      }))
      // Gris y fuera del cuerpo: en la forma 1 sin aura, ahí solo se ve el fondo oscuro.
      const gris = (x: number, y: number) => {
        const i = (y * a.width + x) * 4
        const alto = Math.max(a.data[i], a.data[i + 1], a.data[i + 2])
        const bajo = Math.min(a.data[i], a.data[i + 1], a.data[i + 2])
        return alto > 60 && alto < 200 && alto - bajo < 30 && Math.max(fondo.data[i], fondo.data[i + 1]) < 20
      }
      // La línea fina entre los dos colores es inevitable; una mancha también es gris a 5 píxeles por lado.
      let total = 0
      for (let y = 5; y < a.height - 5; y++)
        for (let x = 5; x < a.width - 5; x++)
          if (gris(x, y) && gris(x - 5, y) && gris(x + 5, y) && gris(x, y - 5) && gris(x, y + 5)) total++
      return total
    }, [dato, sinAura])
  let total = 0
  for (const segundo of [0, 2, 5, 9, 14, 20]) total += await manchas(await ver(0.7, segundo, forma), await ver(0, segundo, 1))
  expect(total / 6).toBeLessThan(40)
})

test('los rayos llegan solos desde la forma 2, y con movimiento reducido en ninguna', async ({ page }) => {
  await abrir(page)
  const ver = (forma: number, reducido: boolean) =>
    page.evaluate(({ f, r }) => {
      window.guerrero!.fijarForma(f as 1)
      window.guerrero!.fijarMovimientoReducido(r)
      return window.guerrero!.visibles()
    }, { f: forma, r: reducido })
  expect((await ver(1, false)).rayos).toBe(false)
  for (let forma = 2; forma <= 6; forma++) {
    expect(await ver(forma, false)).toEqual({ particulas: true, rayos: true })
    expect(await ver(forma, true)).toEqual({ particulas: false, rayos: false })
  }
})

test('de espaldas conserva los efectos de su forma', async ({ page }) => {
  await abrir(page)
  await page.evaluate(async () => {
    const g = window.guerrero!
    g.fijarForma(4)
    g.fijarAura(0.7)
    const fuente = async (a: string) => (await fetch(`/arte-privado/prueba/espalda/${a}`)).blob()
    await g.cambiarVista(fuente, 'espalda', 0)
  })
  await congelar(page)
  await page.evaluate(() => window.guerrero!.fijarMovimientoReducido(true))
  const alLlegar = await foto(page)
  await page.evaluate(() => window.guerrero!.fijarForma(1))
  const azulada = await foto(page)
  expect(await cambios(page, alLlegar, azulada, TODO)).toBeGreaterThan(0.05)
  await page.evaluate(() => window.guerrero!.fijarForma(4))
  expect(await cambios(page, alLlegar, await foto(page), TODO)).toBeLessThan(0.001)
})

test('se recupera si Safari libera la gráfica', async ({ page }) => {
  await abrir(page)
  await congelar(page) // quieto, lo que se recupera debe ser idéntico
  await page.evaluate(() => window.guerrero!.fijarMovimientoReducido(true))
  const antes = await foto(page)
  const mover = (accion: 'loseContext' | 'restoreContext') =>
    page.evaluate((accion) => {
      const gl = document.querySelector('canvas')!.getContext('webgl2')!
      window.extension ??= gl.getExtension('WEBGL_lose_context')!
      window.extension[accion]()
    }, accion)
  await mover('loseContext')
  expect(await page.evaluate(() => document.querySelector('canvas')!.getContext('webgl2')!.isContextLost())).toBe(true)
  await page.waitForTimeout(300)
  await mover('restoreContext')
  await page.waitForTimeout(800)
  expect(await cambios(page, antes, await foto(page), TODO)).toBeLessThan(0.001)
  // Y al volver a moverse sigue dibujando.
  await page.evaluate(() => window.guerrero!.pausar(false))
  const quieto = await foto(page)
  await page.waitForTimeout(700)
  expect(await cambios(page, quieto, await foto(page), TODO)).toBeGreaterThan(0.001)
})

test('con movimiento reducido el aura va más lenta', async ({ page }) => {
  // Reloj controlado: así el resultado no depende de qué tan ocupada esté la computadora.
  await page.clock.install()
  await abrir(page)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000))
  const JUNTO_A_LA_CABEZA: Caja = [0.3, 0.03, 0.4, 0.16]
  const movimiento = async (reducido: boolean) => {
    await page.evaluate((r) => {
      window.guerrero!.fijarAura(1)
      window.guerrero!.pausar(false)
      window.guerrero!.fijarMovimientoReducido(r)
    }, reducido)
    let suma = 0
    for (let i = 0; i < 3; i++) {
      const a = await foto(page)
      await page.clock.runFor(250)
      suma += await cambios(page, a, await foto(page), JUNTO_A_LA_CABEZA)
    }
    return suma
  }
  const normal = await movimiento(false)
  const reducido = await movimiento(true)
  expect(normal).toBeGreaterThan(0.1)
  expect(reducido).toBeLessThan(normal * 0.7)
})

test('el aura no destiñe el cuerpo', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const PIERNA: Caja = [0.395, 0.66, 0.42, 0.79]
  const conAura = async (intensidad: number) => {
    await page.evaluate((i) => {
      window.guerrero!.fijarMovimientoReducido(true) // sin partículas encima
      window.guerrero!.fijarAura(i)
    }, intensidad)
    return foto(page)
  }
  expect(await cambios(page, await conAura(0), await conAura(1), PIERNA)).toBeLessThan(0.1)
})

test('el aura crece junto con el músculo', async ({ page }) => {
  await abrir(page)
  await congelar(page)
  const FUERA_DEL_HOMBRO: Caja = [0.765, 0.23, 0.79, 0.28]
  const luz = (nivel: number) =>
    page
      .evaluate((n) => {
        window.guerrero!.fijarMovimientoReducido(true)
        window.guerrero!.fijarAura(0.3)
        window.guerrero!.fijarNiveles({ hombros: n }, 0)
      }, nivel)
      .then(() => foto(page))
      .then((f) => azul(page, f, FUERA_DEL_HOMBRO))
  expect(await luz(5)).toBeGreaterThan((await luz(0)) * 1.3)
})

test('el guerrero completo cabe con aire arriba', async ({ page }) => {
  await abrir(page)
  const { y, alto } = await page.evaluate(() => window.guerrero!.encuadre())
  const lienzo = (await page.locator('canvas').boundingBox())!
  expect(y).toBeGreaterThanOrEqual(lienzo.height * 0.02)
  expect(y + alto).toBeLessThanOrEqual(lienzo.height)
})
