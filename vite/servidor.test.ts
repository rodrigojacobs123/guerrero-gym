import { resolve } from 'node:path'
import { isFileServingAllowed, resolveConfig } from 'vite'
import { expect, test } from 'vitest'

test('el servidor de desarrollo no entrega nada personal', async () => {
  const config = await resolveConfig({ configFile: resolve('vite.config.ts') }, 'serve')
  const permitido = (ruta: string) => isFileServingAllowed(config, `/@fs${resolve(ruta)}`)
  for (const ruta of [
    '.env', '.env.local', 'privado/foto/x.jpg', 'docs/a.md', 'capturas/a.png', '.git/config',
    '.superpowers/sdd/plan/progress.md', '.claude/settings.json', 'skills-lock.json', 'datos/c.csv', 'x.xlsx',
    'cara.jpg', 'cara.HEIC', 'cert.pem', 'a/b.key',
  ])
    expect(permitido(ruta), ruta).toBe(false)
  for (const ruta of ['src/main.tsx', 'node_modules/pixi.js/lib/index.mjs', 'index.html'])
    expect(permitido(ruta), ruta).toBe(true)
})
