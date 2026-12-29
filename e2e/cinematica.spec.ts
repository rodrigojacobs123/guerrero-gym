import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { ARCHIVOS, type Vista } from '../src/datos/arte.ts'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { marcar } from '../src/datos/acciones.ts'
import { abrirApp, enMexico } from './app'
import { semanasCumplidas } from './datos'
import { conGitHubFalso } from './github'

const MARTES = enMexico('2027-01-26')
const EN_FORMA_2 = { ahora: MARTES, datos: semanasCumplidas(4), formas: [1, 2] }
const cinematica = (page: Page) => page.getByRole('dialog', { name: 'Evolución a Chispa' })
const empezo = (page: Page) => page.waitForFunction(() => window.cinematica)
const irA = (page: Page, segundo: number) => page.evaluate((s) => void window.cinematica!.linea.pause().time(s), segundo)
const formaEnInicio = (page: Page) => page.evaluate(() => window.guerrero!.formaActual())

/** Como si ya se hubiera conectado antes. */
const guardarToken = (page: Page) => page.evaluate(async (token) => {
  const modulo = '/src/datos/almacen.ts'
  const { abrirAlmacen } = await import(/* @vite-ignore */ modulo)
  await (await abrirAlmacen()).guardarToken(token)
}, TOKEN_FALSO)

async function subirArte(archivos: Map<string, unknown>, forma: number) {
  for (const vista of ['frente', 'espalda'] as Vista[]) {
    const carpeta = vista === 'espalda' ? 'espalda/' : ''
    for (const archivo of ARCHIVOS[vista])
      archivos.set(`arte/forma${forma}/${carpeta}${archivo}`, new Uint8Array(await readFile(`privado/arte/prueba/${carpeta}final/${archivo}`)))
  }
}

test('al alcanzar la forma 2 aparece una sola vez y deja al guerrero en su forma nueva', async ({ page }) => {
  const errores = await abrirApp(page, EN_FORMA_2)
  await expect(cinematica(page)).toBeVisible()
  await empezo(page)
  const duracion = await page.evaluate(() => window.cinematica!.linea.duration())
  expect(duracion).toBeGreaterThanOrEqual(6)
  expect(duracion).toBeLessThanOrEqual(10)
  await expect(cinematica(page)).toHaveCount(0, { timeout: 25_000 })
  expect(await formaEnInicio(page)).toBe(2)
  await expect(page.getByRole('button', { name: 'Hoy fui al gym' })).toBeVisible()
  await page.reload()
  await page.waitForFunction(() => window.guerrero)
  await expect(cinematica(page)).toHaveCount(0)
  expect(errores).toEqual([])
})

test('empieza en la forma anterior, cambia con el destello y termina con su nombre', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  await empezo(page)
  const ver = async (segundo: number) => {
    await irA(page, segundo)
    return page.evaluate(() => ({
      forma: window.cinematica!.guerrero.formaActual(),
      destello: Number(getComputedStyle(document.querySelector('.cinematica .destello')!).opacity),
      nombre: Number(getComputedStyle(document.querySelector('.cinematica .nombre')!).opacity),
    }))
  }
  expect(await ver(1)).toEqual({ forma: 1, destello: 0, nombre: 0 })
  expect((await ver(3.5)).forma).toBe(1)
  await irA(page, 3.99) // lo más cerca que llega: la cabeza sigue completa
  const arriba = await page.evaluate(() => {
    const { y, alto } = window.cinematica!.guerrero.encuadre()
    const caja = document.querySelector('.cinematica .lienzo')!.getBoundingClientRect()
    return caja.top + (y + alto * 0.008) * 1.12
  })
  expect(arriba).toBeGreaterThan(0)
  expect((await ver(4.13)).destello).toBeGreaterThan(0.9)
  expect(await ver(5.5)).toEqual({ forma: 2, destello: 0, nombre: 0 })
  expect((await ver(7.4)).nombre).toBe(1)
})

test('Saltar la termina al momento y ya no vuelve', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(cinematica(page)).toHaveCount(0, { timeout: 1000 })
  await page.waitForTimeout(200)
  await page.reload()
  await page.waitForFunction(() => window.guerrero)
  await expect(cinematica(page)).toHaveCount(0)
  expect(await formaEnInicio(page)).toBe(2)
})

test('si se cierra la app a la mitad, la vuelve a ofrecer completa', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  await empezo(page)
  await irA(page, 5)
  await page.reload()
  await expect(cinematica(page)).toBeVisible()
  await empezo(page)
  expect(await page.evaluate(() => window.cinematica!.linea.pause().time())).toBeLessThan(3)
})

test('mientras se ve, lo de atrás no recibe toques', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  await empezo(page)
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(true)
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(cinematica(page)).toHaveCount(0)
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(false)
})

test('sin señal y sin el arte nuevo se queda la forma anterior y lo explica', async ({ page }) => {
  await page.route('https://api.github.com/**', (r) => r.abort())
  await abrirApp(page, { ...EN_FORMA_2, formas: [1] })
  await guardarToken(page)
  await page.reload()
  await expect(page.getByText('Alcanzaste la forma 2. Conéctate a internet para verla.')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Tu guerrero' })).toBeVisible()
  await page.waitForFunction(() => window.guerrero)
  expect(await formaEnInicio(page)).toBe(1)
  await expect(cinematica(page)).toHaveCount(0)
})

test('si el arte llega con la app abierta, espera a que se vuelva a Inicio', async ({ page }) => {
  const github = await conGitHubFalso(page)
  await subirArte(github.archivos, 1)
  await subirArte(github.archivos, 2)
  await abrirApp(page, { ...EN_FORMA_2, formas: [1] })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await expect(page.getByRole('button', { name: 'Ver evolución a Chispa' })).toBeEnabled({ timeout: 15_000 })
  await expect(cinematica(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(cinematica(page)).toBeVisible()
})

test('cuando faltan 2 puntos o menos baja la siguiente, sin enseñarla', async ({ page }) => {
  const github = await conGitHubFalso(page)
  await subirArte(github.archivos, 1)
  await subirArte(github.archivos, 2)
  await abrirApp(page, { ahora: enMexico('2027-01-12'), datos: semanasCumplidas(2) })
  await guardarToken(page)
  await page.reload()
  const enTelefono = () => page.evaluate(async () => {
    const modulo = '/src/datos/almacen.ts'
    const { abrirAlmacen } = await import(/* @vite-ignore */ modulo)
    return Boolean(await (await abrirAlmacen()).leerArte('arte/forma2/espalda/zonas.json'))
  })
  await expect.poll(enTelefono, { timeout: 15_000 }).toBe(true)
  await page.waitForFunction(() => window.guerrero)
  expect(await formaEnInicio(page)).toBe(1)
  await expect(cinematica(page)).toHaveCount(0)
})

test('con movimiento reducido solo hay fundidos', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrirApp(page, EN_FORMA_2)
  await empezo(page)
  const vistos = await page.evaluate(() => {
    const { linea, guerrero } = window.cinematica!
    linea.pause()
    const caja = document.querySelector('.cinematica .lienzo')!
    const muestras = []
    for (let t = 0; t < linea.duration() - 0.01; t += 0.1) {
      linea.time(t)
      muestras.push({
        rayos: guerrero.visibles().rayos, particulas: guerrero.visibles().particulas,
        destello: getComputedStyle(document.querySelector('.cinematica .destello')!).opacity,
        movimiento: new DOMMatrix(getComputedStyle(caja).transform).isIdentity ? 'quieto' : 'se mueve',
      })
    }
    return { distintas: [...new Set(muestras.map((m) => JSON.stringify(m)))], forma: guerrero.formaActual(), dura: linea.duration() }
  })
  expect(vistos.distintas).toEqual([JSON.stringify({ rayos: false, particulas: false, destello: '0', movimiento: 'quieto' })])
  expect(vistos.forma).toBe(2)
  expect(vistos.dura).toBeGreaterThanOrEqual(6)
})

test('si el dibujo nuevo está dañado, sigue la forma anterior y lo dice', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  // La última ruta registrada gana: la de abrirApp taparía a la dañada.
  await page.route(/\/arte-privado\/forma2\/musculoso/, (r) => r.fulfill({ body: 'no es una imagen' }))
  await page.reload()
  await expect(page.getByText('Alcanzaste la forma 2. Su dibujo no se pudo abrir.')).toBeVisible({ timeout: 10_000 })
  await page.waitForFunction(() => window.guerrero)
  expect(await formaEnInicio(page)).toBe(1)
  await expect(page.locator('.escena canvas')).toHaveCount(1)
  await expect(cinematica(page)).toHaveCount(0)
  expect(await page.evaluate(() => document.querySelector('main')!.inert)).toBe(false)
})

test('si se vio primero desde Ajustes, ya no se repite al volver a Inicio', async ({ page }) => {
  const github = await conGitHubFalso(page)
  await subirArte(github.archivos, 1)
  await subirArte(github.archivos, 2)
  await abrirApp(page, { ...EN_FORMA_2, formas: [1] })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await expect(page.getByRole('button', { name: 'Ver evolución a Chispa' })).toBeEnabled({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Ver evolución a Chispa' }).click()
  await expect(cinematica(page)).toBeVisible()
  await page.getByRole('button', { name: 'Saltar' }).click()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await page.waitForFunction(() => window.guerrero)
  await page.waitForTimeout(300)
  await expect(cinematica(page)).toHaveCount(0)
})

test('sin el dibujo de la forma anterior, la evolución no se puede tocar y dice por qué', async ({ page }) => {
  await abrirApp(page, { ...EN_FORMA_2, formas: [2] })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByRole('button', { name: 'Ver evolución a Chispa, falta descargarla' })).toBeDisabled()
})

test('un dibujo que se sube después aparece al sincronizar, sin reiniciar la app', async ({ page }) => {
  const github = await conGitHubFalso(page)
  await subirArte(github.archivos, 1)
  await abrirApp(page, { ...EN_FORMA_2, formas: [1] })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByText('Su dibujo todavía no está en tu repositorio.')).toBeVisible({ timeout: 15_000 })
  await subirArte(github.archivos, 2)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByRole('button', { name: 'Sincronizar' }).click()
  await expect(page.getByRole('button', { name: 'Ver evolución a Chispa' })).toBeEnabled({ timeout: 15_000 })
})

test('una forma ganada por error no gasta su cinemática', async ({ page }) => {
  const lunes = enMexico('2027-01-25')
  const datos = ['2027-01-18', '2027-01-19', '2027-01-20', '2027-01-21'].reduce((g, f) => marcar(g, f, enMexico(f)), semanasCumplidas(3))
  await abrirApp(page, { ahora: lunes, datos, formas: [1, 2] })
  await page.getByRole('button', { name: /^Marcar ayer/ }).click()
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(cinematica(page)).toHaveCount(0)
  await page.getByRole('button', { name: /^Quitar ayer/ }).click()
  await expect(page.getByText('Forma 1 de 6')).toBeVisible()
  await page.getByRole('button', { name: /^Marcar ayer/ }).click()
  await expect(cinematica(page)).toBeVisible()
})

test('con el token vencido, la espera manda a revisar el token', async ({ page }) => {
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' } }))
  await abrirApp(page, { ...EN_FORMA_2, formas: [1] })
  await guardarToken(page)
  await page.reload()
  await expect(page.getByText('Alcanzaste la forma 2. Revisa tu token en Ajustes para verla.')).toBeVisible()
})

test('Evoluciones lista solo las alcanzadas y las repite', async ({ page }) => {
  await abrirApp(page, EN_FORMA_2)
  await page.getByRole('button', { name: 'Saltar' }).click()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByRole('button', { name: /^Ver evolución/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Ver evolución a Chispa' }).click()
  await expect(cinematica(page)).toBeVisible()
  await page.getByRole('button', { name: 'Saltar' }).click()
  await expect(cinematica(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Evoluciones' })).toBeVisible()
})

test('en la forma 1, Evoluciones dice cuándo llega la primera', async ({ page }) => {
  await abrirApp(page)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByText('Aquí podrás repetir cada evolución. La primera, Chispa, llega con 4 puntos.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Ver evolución/ })).toHaveCount(0)
})
