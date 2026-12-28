import type { Page } from '@playwright/test'
import { simularToques } from './app.ts'

/** Zona en coordenadas de 0 a 1 sobre la ilustración. */
export type Caja = [number, number, number, number]

export async function abrir(page: Page, ruta = '/?forma=prueba'): Promise<string[]> {
  simularToques(page)
  const errores: string[] = []
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  page.on('pageerror', (e) => errores.push(String(e)))
  await page.goto(ruta)
  await page.waitForFunction(() => window.guerrero)
  await page.waitForTimeout(300)
  return errores
}

export const foto = async (page: Page) => (await page.locator('canvas').screenshot()).toString('base64')

/** Pone al guerrero quieto en un instante fijo, para comparar capturas. */
export const congelar = (page: Page) => page.evaluate(() => window.guerrero!.pausar(true))

export async function cambios(page: Page, a: string, b: string, caja: Caja): Promise<number> {
  return page.evaluate(
    async ({ a, b, caja }) => {
      const marco = window.guerrero!.encuadre()
      const leer = async (dato: string) => {
        const bytes = Uint8Array.from(atob(dato), (c) => c.charCodeAt(0))
        const mapa = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const lienzo = new OffscreenCanvas(mapa.width, mapa.height)
        const ctx = lienzo.getContext('2d')!
        ctx.drawImage(mapa, 0, 0)
        const k = mapa.width / document.querySelector('canvas')!.clientWidth
        const x = Math.max(0, Math.round((marco.x + caja[0] * marco.ancho) * k))
        const y = Math.max(0, Math.round((marco.y + caja[1] * marco.alto) * k))
        const w = Math.round((caja[2] - caja[0]) * marco.ancho * k)
        const h = Math.round((caja[3] - caja[1]) * marco.alto * k)
        return ctx.getImageData(x, y, w, h).data
      }
      const [p, q] = [await leer(a), await leer(b)]
      let distintos = 0
      for (let i = 0; i < p.length; i += 4)
        if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 8) distintos++
      return distintos / (p.length / 4)
    },
    { a, b, caja },
  )
}
