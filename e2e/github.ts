import type { Page } from '@playwright/test'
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
