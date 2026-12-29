import { expect, test } from 'vitest'
import { calcularProgreso, intensidadAura } from './progreso.ts'
import type { Semana } from './tipos.ts'

const ESTADOS = { C: 'cumplida', I: 'incumplida', P: 'pendiente', E: 'en curso' } as const
const s = (patron: string): Semana[] =>
  [...patron].map((letra, i) => ({ numero: i + 1, lunes: '2026-12-28', dias: 0, habitos: [], estado: ESTADOS[letra as keyof typeof ESTADOS] }))
const C = (n: number) => 'C'.repeat(n)

test.each([
  ['10 puntos, incumplida: no baja del umbral', C(10) + 'I', 10, 3],
  ['14 puntos, incumplida', C(14) + 'I', 13, 3],
  ['17 puntos, cumplida: sube a forma 4', C(18), 18, 4],
  ['nunca menos de 0', 'III', 0, 1],
  ['forma 6', C(42), 42, 6],
])('%s', (_, semanas, puntos, forma) => {
  expect(calcularProgreso(s(semanas))).toMatchObject({ puntos, forma })
})

test('avisa cada forma una sola vez y cuánto falta', () => {
  const p = calcularProgreso(s(C(4) + 'IIC'))
  expect(p.formasAlcanzadas).toEqual([{ forma: 2, semana: 4 }])
  expect(p).toMatchObject({ puntos: 5, siguienteUmbral: 10 })
  expect(calcularProgreso(s(C(50))).siguienteUmbral).toBeNull()
})

test('la racha se rompe al incumplir; pendiente y en curso no la tocan', () => {
  expect(calcularProgreso(s('CCCICCPE'))).toMatchObject({ racha: 2, mejorRacha: 3 })
  expect(calcularProgreso(s('CCI')).racha).toBe(0)
})

test('la deuda se acumula hasta 5 y cada semana cumplida recupera 1', () => {
  expect(calcularProgreso(s('IIC')).deuda).toBe(1)
  expect(calcularProgreso(s('IIIIIIIC')).deuda).toBe(4)
  expect(calcularProgreso(s('CC')).deuda).toBe(0)
})

test.each([[0, 0, 0.2], [5, 0, 0.45], [0, 8, 0.75], [5, 8, 1], [7, 20, 1]])('aura con %i días y racha %i', (dias, racha, valor) => {
  expect(intensidadAura(Math.min(dias, 5) / 5, racha)).toBeCloseTo(valor, 10)
})
