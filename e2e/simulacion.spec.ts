import { expect, test, type Page } from '@playwright/test'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { abrirApp, conDias, enMexico } from './app'
import { conGitHubFalso, subirArte } from './github'

const TODAS = [1, 2, 3, 4, 5, 6]
const DATOS = conDias('2027-01-04', '2027-01-05')
const boton = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const letrero = (page: Page) => page.getByRole('region', { name: 'Simulación' })
const entrar = async (page: Page) => {
  await boton(page, 'Ajustes').click()
  await boton(page, 'Abrir simulación').click()
  await expect(letrero(page)).toBeVisible()
}
const siguiente = async (page: Page, nombre: string) => {
  await boton(page, 'Siguiente forma').click()
  await boton(page, 'Saltar').click()
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible()
}
/** Todo lo que hay en el teléfono, menos los dibujos. */
const enTelefono = (page: Page) => page.evaluate(() => new Promise<string>((listo, falla) => {
  const abrir = indexedDB.open('guerrero')
  abrir.onerror = () => falla(abrir.error)
  abrir.onsuccess = () => {
    const tx = abrir.result.transaction(['datos', 'secreto'])
    const pedidos = ['datos', 'secreto'].flatMap((c) => [tx.objectStore(c).getAllKeys(), tx.objectStore(c).getAll()])
    tx.oncomplete = () => { abrir.result.close(); listo(JSON.stringify(pedidos.map((p) => p.result))) }
  }
}))

test('recorre las 6 formas y al salir los datos y el repositorio siguen idénticos', async ({ page }) => {
  test.slow() // Chromium dibuja sin tarjeta gráfica: con toda la suite a la vez roza el minuto.
  const github = await conGitHubFalso(page)
  github.poner('README.md', 'hola')
  const errores = await abrirApp(page, { ahora: enMexico('2027-01-06'), datos: DATOS, formas: TODAS })
  await boton(page, 'Ajustes').click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await boton(page, 'Guardar token').click()
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  const antes = await enTelefono(page)
  const escrituras = () => github.pedidos.filter((p) => p.metodo !== 'GET').length
  const escritas = escrituras()

  await boton(page, 'Abrir simulación').click()
  for (const nombre of ['Chispa', 'Corriente', 'Forja', 'Tormenta', 'Soberano']) await siguiente(page, nombre)
  await expect(boton(page, 'Siguiente forma')).toBeDisabled()
  await expect.poll(() => page.evaluate(() => window.guerrero!.formaActual())).toBe(6)
  await page.clock.runFor(5000)

  await boton(page, 'Salir').click()
  await expect(letrero(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Despertar' })).toBeVisible()
  await expect(page.getByText('2/5')).toBeVisible()
  await expect(boton(page, 'Hoy hice ejercicio')).toBeEnabled()
  await page.clock.runFor(5000)
  expect(await enTelefono(page)).toBe(antes)
  expect(escrituras()).toBe(escritas)
  expect(errores).toEqual([])
})

test('cumplir sube puntos, fallar baja aura y músculo', async ({ page }) => {
  await abrirApp(page, { datos: DATOS })
  await entrar(page)
  await expect(letrero(page)).toContainText('Semana 1')
  await expect(page.getByText('0 semanas de racha')).toBeVisible()
  for (let i = 0; i < 3; i++) await boton(page, 'Cumplir semana').click()
  await expect(letrero(page)).toContainText('Semana 4')
  await expect(page.getByText('3 de 4 puntos para Chispa')).toBeVisible()
  await expect(page.getByText('3 semanas de racha')).toBeVisible()
  await boton(page, 'Récords').click()
  await expect(page.getByRole('button', { name: /^Pecho, nivel 1 de 5/ })).toBeVisible()
  await boton(page, 'Fallar semana').click()
  await expect(page.getByRole('button', { name: /^Pecho, nivel 0 de 5/ })).toBeVisible()
  await boton(page, 'Inicio').click()
  await expect(page.getByText('2 de 4 puntos para Chispa')).toBeVisible()
  await expect(page.getByText('0 semanas de racha')).toBeVisible()
})

test('el letrero sigue en cada pantalla; Subir, Ajustes y el botón de hoy no están', async ({ page }) => {
  await abrirApp(page, { datos: DATOS })
  await entrar(page)
  for (const pantalla of ['Calendario', 'Récords', 'Inicio']) {
    await boton(page, pantalla).click()
    await expect(letrero(page)).toBeVisible()
    await expect(boton(page, 'Subir')).toBeDisabled()
    await expect(boton(page, 'Hábitos')).toBeDisabled()
    await expect(boton(page, 'Ajustes')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Hoy hice ejercicio|Marcar ayer|Excel/ })).toHaveCount(0)
  }
})

test('cerrar la app a la mitad abre los datos reales', async ({ page }) => {
  await abrirApp(page, { datos: DATOS, formas: TODAS })
  const antes = await enTelefono(page)
  await entrar(page)
  await boton(page, 'Siguiente forma').click()
  await expect(page.getByRole('dialog', { name: 'Evolución a Chispa' })).toBeVisible()
  await page.reload()
  await expect(page.getByText('2/5')).toBeVisible()
  await expect(letrero(page)).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await enTelefono(page)).toBe(antes)
})

test('sin el dibujo de una forma lo explica y sigue mostrando la anterior', async ({ page }) => {
  await abrirApp(page, { datos: DATOS })
  await entrar(page)
  await boton(page, 'Siguiente forma').click()
  await expect(page.getByText('Alcanzaste la forma 2. Conecta tu repositorio en Ajustes para verla.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: 'Chispa' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await page.evaluate(() => window.guerrero!.formaActual())).toBe(1)
})

test('baja el dibujo de la forma simulada y al salir ya no hay que volver a bajarlo', async ({ page }) => {
  const github = await conGitHubFalso(page)
  await subirArte(github.archivos, 2)
  await abrirApp(page, { datos: DATOS })
  await boton(page, 'Ajustes').click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await boton(page, 'Guardar token').click()
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  await boton(page, 'Abrir simulación').click()
  await siguiente(page, 'Chispa')
  expect(await page.evaluate(() => window.guerrero!.formaActual())).toBe(2)
  expect(github.pedidos.some((p) => p.ruta.includes('arte/forma2/delgado.webp'))).toBe(true)
  expect(github.pedidos.some((p) => p.metodo === 'PUT' && p.ruta.includes('arte/'))).toBe(false)
})

test('los controles caben y miden 44 px o más en un iPhone chico', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await abrirApp(page, { datos: DATOS })
  await entrar(page)
  for (const nombre of ['Cumplir semana', 'Fallar semana', 'Siguiente forma', 'Salir']) {
    const caja = (await boton(page, nombre).boundingBox())!
    expect(caja.height).toBeGreaterThanOrEqual(44)
    expect(caja.x).toBeGreaterThanOrEqual(0)
    expect(caja.x + caja.width).toBeLessThanOrEqual(375)
  }
  expect((await page.locator('.escena').boundingBox())!.height).toBeGreaterThan(250)
})
