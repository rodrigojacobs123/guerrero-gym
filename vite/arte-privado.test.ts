import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { servirArte } from './arte-privado'

let servidor: http.Server

beforeAll(async () => {
  const raiz = mkdtempSync(join(tmpdir(), 'arte-'))
  mkdirSync(join(raiz, 'arte/prueba/final'), { recursive: true })
  mkdirSync(join(raiz, 'arte/prueba/espalda/final'), { recursive: true })
  writeFileSync(join(raiz, 'arte/prueba/espalda/final/pelo.webp'), 'imagen')
  mkdirSync(join(raiz, 'foto'))
  writeFileSync(join(raiz, 'arte/prueba/final/delgado.webp'), 'imagen')
  writeFileSync(join(raiz, 'arte/prueba/final/otro.png'), 'no listada')
  writeFileSync(join(raiz, 'foto/cara.jpg'), 'privada')
  const manejar = servirArte(raiz)
  servidor = http.createServer((pedido, respuesta) => manejar(pedido, respuesta, () => respuesta.writeHead(418).end()))
  await new Promise<void>((listo) => servidor.listen(0, listo))
})
afterAll(() => servidor.close())

// http.request conserva los ".." que fetch limpiaría.
const pedir = (path: string) =>
  new Promise<number>((listo) => {
    const { port } = servidor.address() as AddressInfo
    http.get({ port, path }, (r) => (r.resume(), listo(r.statusCode!)))
  })

test('solo entrega las capas finales', async () => {
  expect(await pedir('/arte-privado/prueba/delgado.webp')).toBe(200)
  expect(await pedir('/arte-privado/prueba/espalda/pelo.webp')).toBe(200)
  for (const ruta of [
    '/arte-privado/../foto/cara.jpg',
    '/arte-privado/prueba/../../../foto/cara.jpg',
    '/arte-privado/prueba/..%2f..%2f..%2ffoto/cara.jpg',
    '/arte-privado/prueba/otro.png',
    '/arte-privado/prueba/musculoso.webp',
    '/arte-privado/%E0%A4%A',
  ])
    expect(await pedir(ruta), ruta).toBe(404)
})

test('deja pasar lo que no es arte', async () => {
  expect(await pedir('/src/main.tsx')).toBe(418)
})
