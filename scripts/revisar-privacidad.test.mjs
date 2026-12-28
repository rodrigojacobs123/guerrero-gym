import { expect, test } from 'vitest'
import { archivosProhibidos } from './revisar-privacidad.mjs'

test('bloquea lo privado y deja pasar el código', () => {
  expect(
    archivosProhibidos([
      '.env', 'privado/foto/cara.jpg', 'docs/x.md', 'datos/Mi.XLSX', 'src/foto.HEIC', 'public/cara.png',
      'src/main.tsx', '.env.example', 'public/icono.svg',
    ]),
  ).toEqual(['.env', 'privado/foto/cara.jpg', 'docs/x.md', 'datos/Mi.XLSX', 'src/foto.HEIC', 'public/cara.png'])
})

test('bloquea variantes del archivo de la llave', () => {
  expect(archivosProhibidos(['.env.local', 'arte/.env'])).toEqual(['.env.local', 'arte/.env'])
})
