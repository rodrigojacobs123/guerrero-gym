import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { ARCHIVOS } from '../src/datos/arte.ts'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { abrirApp } from './app'
import { conGitHubFalso } from './github'

test('el guerrero aparece al pegar el token y después sigue ahí sin señal', async ({ page }) => {
  const github = await conGitHubFalso(page)
  for (const archivo of ARCHIVOS.frente) github.archivos.set(`arte/forma1/${archivo}`, new Uint8Array(await readFile(`privado/arte/prueba/final/${archivo}`)))
  await abrirApp(page, { arte: false })
  await expect(page.getByText('Aún no está el arte de tu guerrero.')).toBeVisible()

  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await page.getByText('Todo está guardado en tu repositorio.').waitFor()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByRole('img', { name: 'Tu guerrero' })).toBeVisible()

  await page.unroute('https://api.github.com/**')
  await page.route('https://api.github.com/**', (r) => r.abort())
  await page.reload()
  await expect(page.getByRole('img', { name: 'Tu guerrero' })).toBeVisible()
  await expect(page.getByText('Aún no está el arte de tu guerrero.')).toHaveCount(0)
})

test('si llega arte nuevo con la app abierta, cambia al guerrero sin perder la pantalla', async ({ page }) => {
  const github = await conGitHubFalso(page)
  for (const archivo of ARCHIVOS.frente) github.archivos.set(`arte/forma1/${archivo}`, new Uint8Array(await readFile(`privado/arte/prueba/final/${archivo}`)))
  const errores = await abrirApp(page)
  await page.evaluate(() => Object.assign(window, { anterior: window.guerrero }))
  await page.getByRole('button', { name: 'Ajustes' }).click()
  await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
  await page.getByRole('button', { name: 'Guardar token' }).click()
  await expect.poll(() => page.evaluate(() => window.guerrero !== (window as unknown as { anterior: unknown }).anterior)).toBe(true)
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByRole('img', { name: 'Tu guerrero' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Hoy hice ejercicio' })).toBeVisible()
  expect(errores).toEqual([])
})
