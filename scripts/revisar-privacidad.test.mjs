import { expect, test } from 'vitest'
import { archivosProhibidos, tieneLlave } from './revisar-privacidad.mjs'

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

test('bloquea todos los formatos de foto, video y hoja de cálculo', () => {
  const rutas = ['a.heif', 'a.GIF', 'a.avif', 'a.tiff', 'a.tif', 'a.dng', 'a.mov', 'a.mp4', 'a.numbers', 'a.xlsm']
  expect(archivosProhibidos(rutas)).toEqual(rutas)
})

test('encuentra llaves dentro de archivos permitidos', () => {
  // Se arman por partes para que este archivo no parezca tener una llave.
  const relleno = 'a1B2'.repeat(10)
  expect(tieneLlave('.env.example', 'OPENAI_API_KEY=loquesea\n')).toBe(true)
  expect(tieneLlave('src/a.ts', `const k = "${'sk-' + 'proj-' + relleno}"`)).toBe(true)
  expect(tieneLlave('src/a.ts', 'github_' + 'pat_' + relleno)).toBe(true)
  expect(tieneLlave('src/a.ts', 'gh' + 'p_' + relleno)).toBe(true)
  expect(tieneLlave('.env.example', 'OPENAI_API_KEY=\n')).toBe(false)
  expect(tieneLlave('src/a.css', '.task-lista-de-pendientes-del-dia {}')).toBe(false)
})
