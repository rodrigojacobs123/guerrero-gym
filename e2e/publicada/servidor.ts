import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { test as base } from '@playwright/test'
import { crearGitHubFalso } from '../../src/datos/github-falso.ts'

const BASE = '/guerrero-gym/'
const TIPOS: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
}

/** Sirve una copia de dist/ en la misma ruta que tendrá en GitHub Pages. Cada prueba tiene la suya y la puede modificar. */
export const test = base.extend<{ publicada: { url: string; carpeta: string }; github: ReturnType<typeof crearGitHubFalso> }>({
  publicada: async ({}, usar) => {
    const carpeta = await mkdtemp(join(tmpdir(), 'guerrero-'))
    await cp('dist', carpeta, { recursive: true })
    const servidor = createServer(async (pedido, respuesta) => {
      const ruta = new URL(pedido.url!, 'http://x').pathname
      const archivo = ruta === BASE ? 'index.html' : normalize(ruta.replace(BASE, ''))
      const contenido = ruta.startsWith(BASE) && !archivo.startsWith('..') ? await readFile(join(carpeta, archivo)).catch(() => null) : null
      respuesta.writeHead(contenido ? 200 : 404, { 'Content-Type': TIPOS[extname(archivo)] ?? 'text/plain', 'Cache-Control': 'no-cache' }).end(contenido)
    })
    await new Promise<void>((listo) => servidor.listen(0, listo))
    await usar({ url: `http://localhost:${(servidor.address() as AddressInfo).port}${BASE}`, carpeta })
    servidor.closeAllConnections()
    servidor.close()
    await rm(carpeta, { recursive: true })
  },

  /**
   * GitHub falso en un servidor local de verdad. Aquí no sirve page.route: Safari no deja interceptar
   * peticiones cuando la app ya tiene su service worker, y llegarían al GitHub real.
   */
  github: async ({ page }, usar) => {
    const github = crearGitHubFalso()
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'accept, authorization, content-type, x-github-api-version', 'Access-Control-Allow-Methods': 'GET, PUT' }
    const servidor = createServer(async (pedido, respuesta) => {
      if (pedido.method === 'OPTIONS') return respuesta.writeHead(204, cors).end()
      const partes: Buffer[] = []
      for await (const parte of pedido) partes.push(parte)
      const cuerpo = Buffer.concat(partes).toString() || undefined
      const r = await github.pedir(`https://api.github.com${pedido.url}`, { method: pedido.method, headers: pedido.headers as Record<string, string>, body: cuerpo })
      respuesta.writeHead(r.status, cors).end(Buffer.from(await r.arrayBuffer()))
    })
    await new Promise<void>((listo) => servidor.listen(0, listo))
    await page.addInitScript((local) => {
      const real = window.fetch
      window.fetch = (url, opciones) => real(typeof url === 'string' ? url.replace('https://api.github.com', local) : url, opciones)
    }, `http://localhost:${(servidor.address() as AddressInfo).port}`)
    await usar(github)
    servidor.closeAllConnections()
    servidor.close()
  },
})
