import { appendFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Page } from '@playwright/test'
import { ARCHIVOS } from '../../src/datos/arte.ts'
import { TOKEN_FALSO } from '../../src/datos/github-falso.ts'
import { enMexico, simularToques } from '../app.ts'
import { test } from './servidor.ts'

const abrir = async (page: Page, url: string) => {
  simularToques(page)
  await page.clock.install({ time: enMexico('2027-01-04') })
  await page.goto(url)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
}

test('sin señal abre, marca, lee un archivo y cambia de pantalla; al volver la red, sube la marca', async ({ page, context, publicada, github }) => {
  for (const archivo of ARCHIVOS.frente) github.archivos.set(`arte/forma1/${archivo}`, new Uint8Array(await readFile(`privado/arte/prueba/final/${archivo}`)))
  await abrir(page, publicada.url)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await page.getByText('Todo está guardado en tu repositorio.').waitFor()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.getByRole('img', { name: 'Tu guerrero' }).waitFor()

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('img', { name: 'Tu guerrero' })).toBeVisible()
  await page.getByRole('button', { name: 'Hoy fui al gym' }).click()
  await expect(page.getByText('1/5')).toBeVisible()
  for (const [boton, titulo] of [['Calendario', 'Enero de 2027'], ['Récords', 'Récords'], ['Subir', 'Subir Excel']]) {
    await page.getByRole('button', { name: boton, exact: true }).click()
    await expect(page.getByRole('heading', { name: titulo })).toBeVisible()
  }
  // El lector de Excel se carga aparte: también tiene que estar guardado.
  await page.getByLabel('Elegir archivos').setInputFiles({ name: 'malo.xlsx', mimeType: '', buffer: Buffer.from('no') })
  await expect(page.getByRole('alert')).toContainText('no es un Excel')
  expect(github.archivos.has('datos/marcas.json')).toBe(false)

  await context.setOffline(false)
  await page.evaluate(() => dispatchEvent(new Event('online')))
  await expect.poll(() => github.archivos.has('datos/marcas.json') && Object.keys(github.ver('datos/marcas.json').marcas)).toEqual(['2027-01-04'])
})

test('la caché de la app no guarda respuestas de GitHub, el token ni imágenes del guerrero', async ({ page, publicada, github }) => {
  await abrir(page, publicada.url)
  await page.reload()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await page.getByText('Todo está guardado en tu repositorio.').waitFor()
  expect(github.pedidos.length).toBeGreaterThan(0)
  const urls = await page.evaluate(async () => {
    const caches_ = await Promise.all((await caches.keys()).map((k) => caches.open(k)))
    return (await Promise.all(caches_.map((c) => c.keys()))).flat().map((r) => r.url)
  })
  expect(urls.length).toBeGreaterThan(5)
  expect(urls.filter((u) => !u.startsWith(publicada.url))).toEqual([])
  expect(urls.filter((u) => u.includes('.png')).map((u) => new URL(u).pathname.split('/').at(-1)).sort()).toEqual(['icono-180.png', 'icono-192.png', 'icono-512.png'])
})

test('una versión nueva se ofrece y solo se aplica al tocar Actualizar', async ({ page, publicada }) => {
  await abrir(page, publicada.url)
  await expect(page.getByText('Hay una versión nueva.')).toHaveCount(0)
  await appendFile(join(publicada.carpeta, 'sw.js'), '\n// versión nueva')
  await page.reload()
  await expect(page.getByText('Hay una versión nueva.')).toBeVisible()
  await page.evaluate(() => Object.assign(window, { misma: true }))
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => 'misma' in window)).toBe(true)
  await page.getByRole('button', { name: 'Actualizar' }).click()
  await expect.poll(() => page.evaluate(() => 'misma' in window).catch(() => true)).toBe(false)
  await expect(page.getByRole('button', { name: 'Calendario' })).toBeVisible()
  await expect(page.getByText('Hay una versión nueva.')).toHaveCount(0)
})

test('se puede instalar: nombre, iconos y pantalla completa', async ({ page, publicada }) => {
  await page.goto(publicada.url)
  const manifiesto = await (await page.request.get(new URL((await page.locator('link[rel=manifest]').getAttribute('href'))!, publicada.url).href)).json()
  expect(manifiesto).toMatchObject({ name: 'Guerrero Gym', short_name: 'Guerrero', display: 'standalone', start_url: '/guerrero-gym/', scope: '/guerrero-gym/' })
  const iconos = [...manifiesto.icons.map((i: { src: string }) => i.src), await page.locator('link[rel=apple-touch-icon]').getAttribute('href')]
  for (const icono of iconos) expect((await page.request.get(new URL(icono, publicada.url).href)).status()).toBe(200)
})
