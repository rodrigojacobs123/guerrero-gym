import { expect, test } from 'vitest'
import { evaluarSemanas, puedeDeshacer, puedeMarcar } from './asistencia.ts'
import type { Fecha, Marca } from './tipos.ts'

const marcar = (...fechas: Fecha[]): Marca[] => fechas.map((fecha) => ({ fecha, creadaEl: fecha, origen: 'boton' }))

test('solo se marca hoy o ayer, una vez y desde el inicio', () => {
  expect(puedeMarcar('2026-12-30', '2026-12-30', [])).toBe(true)
  expect(puedeMarcar('2026-12-29', '2026-12-30', [])).toBe(true)
  expect(puedeMarcar('2026-12-28', '2026-12-30', [])).toBe(false)
  expect(puedeMarcar('2026-12-31', '2026-12-30', [])).toBe(false)
  expect(puedeMarcar('2026-12-27', '2026-12-28', [])).toBe(false)
  expect(puedeMarcar('2026-12-30', '2026-12-30', marcar('2026-12-30'))).toBe(false)
})

test('se deshace hoy, y ayer solo si se marcó hoy', () => {
  expect(puedeDeshacer('2026-12-30', '2026-12-30', marcar('2026-12-30'))).toBe(true)
  expect(puedeDeshacer('2026-12-29', '2026-12-30', marcar('2026-12-29'))).toBe(false)
  expect(puedeDeshacer('2026-12-29', '2026-12-30', [{ fecha: '2026-12-29', creadaEl: '2026-12-30', origen: 'boton' }])).toBe(true)
  expect(puedeDeshacer('2026-12-30', '2026-12-30', [])).toBe(false)
})

const cuatro = marcar('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31')
const domingoTarde: Marca = { fecha: '2027-01-03', creadaEl: '2027-01-04', origen: 'boton' }
const casos: [string, Marca[], Fecha, string][] = [
  ['4 días, lunes sin marcar el domingo', cuatro, '2027-01-04', 'pendiente'],
  ['4 días, el martes ya cerró', cuatro, '2027-01-05', 'incumplida'],
  ['4 días y el domingo se marca el lunes', [...cuatro, domingoTarde], '2027-01-04', 'cumplida'],
  ['4 días con el domingo incluido', marcar('2026-12-28', '2026-12-29', '2026-12-30', '2027-01-03'), '2027-01-04', 'incumplida'],
  ['3 días no esperan al lunes', cuatro.slice(0, 3), '2027-01-04', 'incumplida'],
  ['5 días, todavía es domingo', [...cuatro, ...marcar('2027-01-01')], '2027-01-03', 'en curso'],
  ['5 días, el lunes', [...cuatro, ...marcar('2027-01-01')], '2027-01-04', 'cumplida'],
]
test.each(casos)('%s', (_, marcas, hoy, estado) => {
  expect(evaluarSemanas(marcas, hoy)[0].estado).toBe(estado)
})

test('incluye semanas sin marcas, ignora repetidas y lo anterior al inicio', () => {
  const semanas = evaluarSemanas([...marcar('2026-12-20', '2026-12-28'), ...marcar('2026-12-28')], '2027-01-12')
  expect(semanas.map((s) => [s.numero, s.dias, s.estado])).toEqual([[1, 1, 'incumplida'], [2, 0, 'incumplida'], [3, 0, 'en curso']])
  expect(evaluarSemanas([], '2026-12-27')).toEqual([])
})
