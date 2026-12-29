import { devices, expect, test, type Page } from '@playwright/test'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { abrirApp, conDias, enMexico, simularToques } from './app'
import { conGitHubFalso } from './github'

const ACTIVADOS = 'Activados. Te aviso a las 7:00 a.m.'
const activar = (page: Page) => page.getByRole('button', { name: 'Activar recordatorios' })

type Telefono = { permiso: string; responde: string; suscripcion: string | null; veces: number }

/** Un servicio de avisos dentro de la página, que sobrevive a recargarla. Ninguna prueba habla con Apple. */
async function conAvisos(page: Page) {
  await page.route('**/src/avisos/llave.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const LLAVE_PUBLICA = 'BAAA'" }))
  await page.addInitScript(() => {
    const leer = () => JSON.parse(localStorage.getItem('avisos-falsos') ?? '{"permiso":"default","responde":"granted","suscripcion":null,"veces":0}')
    const cambiar = (c: object) => localStorage.setItem('avisos-falsos', JSON.stringify({ ...leer(), ...c }))
    const crear = (endpoint: string) => ({
      endpoint,
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh: 'p', auth: 'a' } }),
      unsubscribe: async () => (cambiar({ suscripcion: null }), true),
    })
    Object.defineProperty(window, 'Notification', { value: { get permission() { return leer().permiso } } })
    Object.defineProperty(window, 'pushManager', { value: {
      getSubscription: async () => (leer().suscripcion ? crear(leer().suscripcion) : null),
      subscribe: async () => {
        const { permiso, responde, veces } = leer()
        if (permiso === 'default') cambiar({ permiso: responde })
        if (leer().permiso !== 'granted') throw new DOMException('no', 'NotAllowedError')
        cambiar({ suscripcion: `https://web.push.apple.com/${veces + 1}`, veces: veces + 1 })
        return crear(leer().suscripcion)
      },
    } })
  })
  return {
    ver: () => page.evaluate(() => JSON.parse(localStorage.getItem('avisos-falsos') ?? 'null')) as Promise<Telefono | null>,
    cambiar: (c: Partial<Telefono>) => page.evaluate((nuevo) => {
      const antes = JSON.parse(localStorage.getItem('avisos-falsos') ?? '{"permiso":"default","responde":"granted","suscripcion":null,"veces":0}')
      localStorage.setItem('avisos-falsos', JSON.stringify({ ...antes, ...nuevo }))
    }, c),
  }
}

async function abrir(page: Page, { token = true } = {}) {
  const github = await conGitHubFalso(page)
  const telefono = await conAvisos(page)
  await abrirApp(page, { ahora: enMexico('2027-01-05'), datos: conDias('2027-01-04') })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  if (token) {
    await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
    await page.getByRole('button', { name: 'Guardar token' }).click()
    await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  }
  return { github, telefono }
}

async function reabrir(page: Page) {
  await page.reload()
  await page.waitForFunction(() => window.guerrero)
}

test('activar guarda la suscripción en el repositorio y sigue activa al volver a abrir', async ({ page }) => {
  const { github } = await abrir(page)
  await activar(page).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
  expect(github.ver('avisos/suscripcion.json')).toMatchObject({ version: 1, suscripcion: { endpoint: 'https://web.push.apple.com/1', keys: { p256dh: 'p', auth: 'a' } } })
  await reabrir(page)
  await expect(page.getByText('Tus recordatorios se desactivaron.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
})

test('sin token pide conectar primero el repositorio', async ({ page }) => {
  await abrir(page, { token: false })
  await expect(page.getByText('Conecta primero tu repositorio: desde ahí se mandan los avisos.')).toBeVisible()
  await expect(activar(page)).toHaveCount(0)
})

test('sin señal al guardar no dice que quedaron activados', async ({ page }) => {
  const { github, telefono } = await abrir(page)
  await page.route('https://api.github.com/**', (r) => r.abort())
  await activar(page).click()
  await expect(page.getByRole('alert')).toHaveText('Sin señal: no pude activarlos. Inténtalo con internet.')
  await expect(page.getByText(ACTIVADOS)).toHaveCount(0)
  await expect(activar(page)).toBeEnabled()
  expect((await telefono.ver())!.suscripcion).toBeNull()
  expect(github.archivos.has('avisos/suscripcion.json')).toBe(false)
})

test('si se niega el permiso, explica dónde cambiarlo', async ({ page }) => {
  const { telefono } = await abrir(page)
  await telefono.cambiar({ responde: 'denied' })
  await activar(page).click()
  await expect(page.getByText('Los avisos están bloqueados. En tu iPhone abre Configuración, Notificaciones, Guerrero y permítelos.')).toBeVisible()
})

test('si iOS borra la suscripción, avisa en Inicio y se puede reactivar', async ({ page }) => {
  const { github, telefono } = await abrir(page)
  await activar(page).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
  await telefono.cambiar({ suscripcion: null })
  await reabrir(page)
  await page.getByRole('button', { name: /^Tus recordatorios se desactivaron/ }).click()
  await page.getByRole('button', { name: 'Reactivar recordatorios' }).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
  expect(github.ver('avisos/suscripcion.json').suscripcion.endpoint).toBe('https://web.push.apple.com/2')
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByRole('button', { name: /^Tus recordatorios se desactivaron/ })).toHaveCount(0)
})

test('si Apple dice que venció, al reactivar pide una dirección nueva', async ({ page }) => {
  const { github } = await abrir(page)
  await activar(page).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
  github.poner('avisos/ultimo.json', { version: 1, fecha: '2027-01-06', momento: '2027-01-06T13:00:00.000Z', resultado: 'vencida' })
  await reabrir(page)
  await page.getByRole('button', { name: /^Tus recordatorios se desactivaron/ }).click()
  await page.clock.setSystemTime(enMexico('2027-01-06'))
  await page.getByRole('button', { name: 'Reactivar recordatorios' }).click()
  await expect(page.getByText(ACTIVADOS)).toBeVisible()
  expect(github.ver('avisos/suscripcion.json').suscripcion.endpoint).toBe('https://web.push.apple.com/2')
})

test('desactivar los quita del repositorio y del teléfono', async ({ page }) => {
  const { github, telefono } = await abrir(page)
  await activar(page).click()
  await page.getByRole('button', { name: 'Desactivar recordatorios' }).click()
  await expect(activar(page)).toBeVisible()
  expect(github.ver('avisos/suscripcion.json').suscripcion).toBeNull()
  expect((await telefono.ver())!.suscripcion).toBeNull()
  await reabrir(page)
  await expect(page.getByRole('button', { name: /^Tus recordatorios se desactivaron/ })).toHaveCount(0)
})

test('el aviso del domingo abre Subir y no vuelve a hacerlo al recargar', async ({ page }) => {
  await abrirApp(page)
  await page.goto('/?ir=subir')
  await expect(page.getByRole('heading', { level: 1, name: 'Subir Excel' })).toBeVisible()
  await expect.poll(() => new URL(page.url()).search).toBe('')
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByRole('button', { name: 'Hoy hice ejercicio' })).toBeVisible()
})

test.describe('en Safari de iPhone', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent })
  test('sin instalar, explica el paso y enseña la guía', async ({ page }) => {
    simularToques(page)
    await conAvisos(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'Usarla en Safari' }).click()
    await page.getByRole('button', { name: 'Ajustes' }).click()
    await expect(page.getByText('Para recibirlos, abre la app desde su icono en la pantalla de inicio.')).toBeVisible()
    await page.getByRole('button', { name: 'Cómo instalarla' }).click()
    await expect(page.getByRole('heading', { name: 'Instala la app' })).toBeVisible()
  })
})
