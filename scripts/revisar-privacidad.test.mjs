import { expect, test } from 'vitest'
import { archivosProhibidos, tieneLlave } from './revisar-privacidad.mjs'

test('bloquea lo privado y deja pasar el código', () => {
  expect(
    archivosProhibidos([
      '.env', 'privado/foto/cara.jpg', 'docs/x.md', 'datos/Mi.XLSX', 'src/foto.HEIC', 'public/cara.png', 'public/delgado.webp', 'privado/lotes/forma2.toml', 'arte/lotes/forma2.toml',
      'src/main.tsx', '.env.example', 'public/icono.svg',
    ]),
  ).toEqual(['.env', 'privado/foto/cara.jpg', 'docs/x.md', 'datos/Mi.XLSX', 'src/foto.HEIC', 'public/cara.png', 'public/delgado.webp', 'privado/lotes/forma2.toml', 'arte/lotes/forma2.toml'])
})

test('los tres iconos públicos son la única excepción', () => {
  expect(archivosProhibidos([
    'public/icono-180.png', 'public/icono-192.png', 'public/icono-512.png',
    'public/icono-1024.png', 'public/icono-180.jpg', 'src/icono-180.png', 'x/public/icono-180.png', 'public/icono-180.png.png',
  ])).toEqual(['public/icono-1024.png', 'public/icono-180.jpg', 'src/icono-180.png', 'x/public/icono-180.png', 'public/icono-180.png.png'])
})

test('las instrucciones del arte describen a la persona: solo se publica el ejemplo', () => {
  expect(archivosProhibidos(['arte/lotes/forma1.toml', 'arte/lotes/forma2.toml', 'arte/lotes/ejemplo.toml'])).toEqual(['arte/lotes/forma1.toml', 'arte/lotes/forma2.toml'])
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
