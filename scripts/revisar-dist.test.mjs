import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { revisarDist } from './revisar-dist.mjs'

const carpeta = (archivos) => {
  const raiz = mkdtempSync(join(tmpdir(), 'dist-'))
  for (const [ruta, contenido] of Object.entries({ 'index.html': '<html>', 'icono-180.png': 'x', ...archivos })) {
    mkdirSync(dirname(join(raiz, ruta)), { recursive: true })
    writeFileSync(join(raiz, ruta), contenido)
  }
  return raiz
}
const revisar = (archivos) => revisarDist(carpeta(archivos), ['Press Secreto'])

test('acepta la app con sus tres iconos', () => {
  expect(revisar({ 'icono-192.png': 'x', 'icono-512.png': 'x', 'assets/a.js': 'let a', '.nojekyll': '', 'manifest.webmanifest': '{}' })).toEqual([])
})

test('rechaza imágenes, datos y cualquier tipo de archivo que no espera', () => {
  expect(revisar({ 'pelo.png': 'x', 'assets/icono-180.png': 'x', 'zonas.json': '{}', 'a.js.map': '{}' }).map((p) => p.split(':')[0]))
    .toEqual(['a.js.map', 'assets/icono-180.png', 'pelo.png', 'zonas.json'])
})

test('rechaza llaves, rutas de la Mac, la carpeta privada y ejercicios reales', () => {
  const llave = 'github_' + 'pat_' + 'a1B2'.repeat(10)
  expect(revisar({ 'assets/a.js': `"${llave}"` })).toEqual(['assets/a.js: contiene una llave'])
  expect(revisar({ 'assets/a.js': '"/Users/alguien/x"' })).toEqual(['assets/a.js: contiene una ruta de la Mac'])
  expect(revisar({ 'assets/a.js': 'fetch("/arte-privado/forma1")' })).toEqual(['assets/a.js: menciona la carpeta privada'])
  expect(revisar({ 'assets/a.js': '"press secreto"' })).toEqual(['assets/a.js: contiene un ejercicio de tu tabla (Press Secreto)'])
})

test('una carpeta sin compilar no pasa', () => {
  expect(revisarDist(join(tmpdir(), 'no-existe-guerrero'), [])).toEqual(['No hay app compilada en dist/.'])
})
