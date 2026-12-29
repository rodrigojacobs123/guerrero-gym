import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { ARCHIVOS, type Vista } from '../src/datos/arte.ts'
import { crearGitHubFalso } from '../src/datos/github-falso.ts'

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' }

/** Conecta la página con un repo privado simulado: ninguna prueba toca GitHub. */
export async function conGitHubFalso(page: Page) {
  const github = crearGitHubFalso()
  await page.route('https://api.github.com/**', async (r) => {
    const pedido = r.request()
    if (pedido.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS })
    const respuesta = await github.pedir(pedido.url(), { method: pedido.method(), headers: pedido.headers(), body: pedido.postData() ?? undefined })
    return r.fulfill({ status: respuesta.status, headers: CORS, body: Buffer.from(await respuesta.arrayBuffer()) })
  })
  return github
}

/** Pone el maniquí de prueba en el repo simulado como si fuera esa forma. */
export async function subirArte(archivos: Map<string, unknown>, forma: number) {
  for (const vista of ['frente', 'espalda'] as Vista[]) {
    const carpeta = vista === 'espalda' ? 'espalda/' : ''
    for (const archivo of ARCHIVOS[vista])
      archivos.set(`arte/forma${forma}/${carpeta}${archivo}`, new Uint8Array(await readFile(`privado/arte/prueba/${carpeta}final/${archivo}`)))
  }
}
