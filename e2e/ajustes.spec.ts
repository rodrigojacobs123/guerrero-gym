import { expect, test, type Page } from '@playwright/test'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { VACIO } from '../src/datos/tipos.ts'
import { abrirApp, conDias, enMexico } from './app'
import { mesInventado } from './datos'
import { conGitHubFalso } from './github'

const abrir = async (page: Page, datos = conDias('2027-01-18')) => {
  const github = await conGitHubFalso(page)
  await abrirApp(page, { ahora: enMexico('2027-01-18'), datos })
  await page.getByRole('button', { name: 'Ajustes' }).click()
  return github
}
const pegar = async (page: Page, token: string) => {
  await page.getByLabel('Token de GitHub').fill(token)
  await page.getByRole('button', { name: 'Guardar token' }).click()
}

test('un token válido sincroniza y solo muestra sus últimos 4 caracteres', async ({ page }) => {
  const github = await abrir(page)
  await pegar(page, `  ${TOKEN_FALSO}\n`)
  await expect(page.getByText('Token guardado. Termina en 1234.')).toBeVisible()
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  expect(Object.keys(github.ver('datos/marcas.json').marcas)).toEqual(['2027-01-18'])
  expect(await page.content()).not.toContain(TOKEN_FALSO)
  await page.reload()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByText('Termina en 1234.')).toBeVisible()
})

test('un token malo explica el problema y no se guarda', async ({ page }) => {
  await abrir(page)
  await pegar(page, 'github_pat_equivocado')
  await expect(page.getByRole('alert')).toHaveText('Tu token venció o está mal copiado. Crea otro y pégalo en Ajustes.')
  await expect(page.getByText('Tus datos solo están en este teléfono.')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await expect(page.getByLabel('Token de GitHub')).toBeVisible()
})

test('un teléfono nuevo recupera sus datos y sus zonas al pegar el token', async ({ page }) => {
  const github = await abrir(page, VACIO)
  const { repartir } = await import('../src/datos/archivos.ts')
  for (const [ruta, contenido] of Object.entries(repartir(mesInventado()))) github.poner(ruta, contenido)
  await pegar(page, TOKEN_FALSO)
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  await page.getByRole('button', { name: 'Calendario' }).click()
  await expect(page.getByText('Tu mejor racha: 2 semanas')).toBeVisible()
})

test('quitar el token pide confirmar y conserva los datos', async ({ page }) => {
  await abrir(page)
  await pegar(page, TOKEN_FALSO)
  await page.getByRole('button', { name: 'Quitar token' }).click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('Termina en 1234.')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar token' }).click()
  await page.getByRole('button', { name: 'Sí, quitarlo' }).click()
  await expect(page.getByLabel('Token de GitHub')).toBeVisible()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByText('1/5')).toBeVisible()
})

test('corregir la zona de un ejercicio recalcula su nivel', async ({ page }) => {
  await abrir(page, mesInventado())
  await page.getByText('Zonas de tus 4 ejercicios').click()
  await page.getByLabel('Press de prueba').selectOption('Hombros')
  await page.getByRole('button', { name: 'Récords' }).click()
  await expect(page.getByRole('button', { name: /^Hombros/ })).toContainText('12.5 %')
})

test('el enlace para crear el token pide solo el permiso necesario', async ({ page }) => {
  await abrir(page)
  const enlace = new URL((await page.getByRole('link', { name: 'Crear token en GitHub' }).getAttribute('href'))!)
  expect([enlace.origin, enlace.pathname]).toEqual(['https://github.com', '/settings/personal-access-tokens/new'])
  expect(Object.fromEntries(enlace.searchParams)).toEqual({ name: 'guerrero-gym', expires_in: '366', contents: 'write' })
})

test('si los datos del repositorio están dañados, Inicio lo señala', async ({ page }) => {
  const github = await abrir(page)
  await pegar(page, TOKEN_FALSO)
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  github.poner('datos/marcas.json', 'roto')
  await page.getByRole('button', { name: 'Sincronizar' }).click()
  await expect(page.getByText('El archivo datos/marcas.json está dañado. No cambié nada.')).toBeVisible()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByRole('button', { name: 'Ajustes, hay un problema al sincronizar' })).toBeVisible()
})

test('un token de solo lectura se explica y no se guarda', async ({ page }) => {
  const github = await abrir(page, VACIO)
  const pedir = github.pedir
  github.pedir = (async (url, o) => (o?.method === 'PUT' ? new Response('{}', { status: 403 }) : pedir(url, o))) as typeof fetch
  await pegar(page, TOKEN_FALSO)
  await expect(page.getByRole('alert')).toContainText('El token puede leer guerrero-gym-datos, pero no guardar.')
  await expect(page.getByText('Todo está guardado en tu repositorio.')).toHaveCount(0)
  await expect(page.getByText('Tus datos solo están en este teléfono.')).toBeVisible()
})
