import { expect, test } from 'vitest'
import { serie } from './ayudas-pruebas.ts'
import { agruparSesiones, calcularRecords, estimar1RM } from './records.ts'
import type { Serie } from './tipos.ts'

const [d1, d2, d3] = ['2027-01-04', '2027-01-06', '2027-01-08']
const records = (...series: Serie[]) => calcularRecords(agruparSesiones(series)).map((r) => [r.fecha, r.tipo, r.antes, r.ahora])

test('Epley hasta 15 reps; con 1 rep es el peso', () => {
  expect(estimar1RM(100, 1)).toBe(100)
  expect(estimar1RM(90, 10)).toBeCloseTo(120, 10)
  expect(estimar1RM(90, 16)).toBeNull()
})

test('la primera sesión fija la base; la segunda da los tres récords', () => {
  expect(records(serie(d1, 60, 10))).toEqual([])
  expect(records(serie(d1, 60, 10), serie(d2, 60, 12), serie(d2, 65, 10))).toEqual([
    [d2, 'peso', 60, 65], [d2, 'reps', 10, 12], [d2, '1rm', 80, expect.closeTo(86.667, 2)],
  ])
})

test('el orden en que llegan las series no cambia los récords', () => {
  expect(records(serie(d2, 65, 10), serie(d3, 60, 10), serie(d1, 60, 10))).toEqual([
    [d2, 'peso', 60, 65], [d2, '1rm', 80, expect.closeTo(86.667, 2)],
  ])
})

test('un peso nunca usado no da récord de reps', () => {
  expect(records(serie(d1, 60, 10), serie(d2, 50, 15))).toEqual([])
})

test('pesos convertidos de libras no dan récords falsos', () => {
  expect(records(serie(d1, 49.895, 10), serie(d2, 49.896, 10))).toEqual([])
  expect(records(serie(d1, 49.896, 10), serie(d2, 49.895, 11))).toEqual([
    [d2, 'reps', 10, 11], [d2, '1rm', expect.any(Number), expect.any(Number)],
  ])
})

test('antes del inicio solo hay base', () => {
  expect(records(serie('2026-01-12', 60, 10), serie('2026-12-20', 80, 10), serie(d1, 70, 10))).toEqual([])
  expect(records(serie('2026-01-12', 60, 10), serie(d1, 70, 10)).map((r) => r[1])).toEqual(['peso', '1rm'])
})

test('sin peso solo hay récord por reps', () => {
  expect(records(serie(d1, null, 8), serie(d2, null, 9), serie(d2, 0, 10))).toEqual([[d2, 'reps', 8, 10]])
})

test('calentamiento fuera, reps decimales hacia abajo y series sin reps ignoradas', () => {
  expect(records(
    serie(d1, 60, 2), serie(d2, 90, 5, { tipo: 'Warm-Up Set' }), serie(d2, 60, 2.33), serie(d2, 60, null),
  )).toEqual([])
})

test('en una sesión, el récord de reps es el del peso mayor', () => {
  const todos = calcularRecords(agruparSesiones([serie(d1, 60, 8), serie(d1, 50, 8), serie(d2, 60, 9), serie(d2, 50, 12)]))
  expect(todos.filter((r) => r.tipo === 'reps')).toMatchObject([{ antes: 8, ahora: 9, peso: 60 }])
})
