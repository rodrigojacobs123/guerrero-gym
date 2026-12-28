import { expect, test } from 'vitest'
import { REGLAS } from '../reglas/config'
import { FORMAS_VISUALES } from './formas'

test('hay efectos para cada forma del juego', () => {
  expect(FORMAS_VISUALES).toHaveLength(REGLAS.umbralesForma.length)
})

test('la energía nunca baja al subir de forma, y siempre cambia algo', () => {
  for (let i = 1; i < FORMAS_VISUALES.length; i++) {
    const [antes, ahora] = [FORMAS_VISUALES[i - 1], FORMAS_VISUALES[i]]
    for (const dato of ['altura', 'densidad', 'particulas', 'rayosPorMinuto'] as const) expect(ahora[dato]).toBeGreaterThanOrEqual(antes[dato])
    expect(ahora).not.toEqual(antes)
  }
})

test('ninguna pasa de 160 partículas, para no perder fluidez', () => {
  expect(Math.max(...FORMAS_VISUALES.map((f) => f.particulas))).toBeLessThanOrEqual(160)
})

test('las tres primeras son azules y las tres últimas doradas con borde azul', () => {
  expect(FORMAS_VISUALES.map((f) => f.borde !== null)).toEqual([false, false, false, true, true, true])
  expect(new Set(FORMAS_VISUALES.slice(0, 3).map((f) => f.aura)).size).toBe(1)
  expect(new Set(FORMAS_VISUALES.slice(3).map((f) => f.aura)).size).toBe(1)
  expect(FORMAS_VISUALES[3].borde).toBe(FORMAS_VISUALES[0].aura)
})
