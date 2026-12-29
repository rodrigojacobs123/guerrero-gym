import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

// Necesita `npm ci` dentro de avisos/.
test('Node corre la tarea sin compilar, como en GitHub Actions, y se detiene si falta la llave', () => {
  const { status, stderr } = spawnSync('node', ['avisos/avisar.ts'], { encoding: 'utf8', env: { PATH: process.env.PATH } })
  expect(stderr).toContain('Error: Falta LLAVE_PRIVADA_AVISOS.')
  expect(status).toBe(1)
})
