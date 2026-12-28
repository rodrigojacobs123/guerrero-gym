import { expect, test } from 'vitest'
import { serie } from '../reglas/ayudas-pruebas.ts'
import { calcularMusculo } from '../reglas/musculo.ts'
import { agruparSesiones } from '../reglas/records.ts'
import { puntosDeEjercicio } from './series.ts'

const sinPeso = { ejercicio: 'Barra de prueba' }
const sesiones = agruparSesiones([
  serie('2026-12-20', 60, 8), serie('2026-12-22', 60, 8), serie('2026-12-24', 60, 8),
  serie('2027-01-05', 66, 8), serie('2027-01-07', 40, 20), serie('2027-01-09', 60, 8),
  serie('2027-01-05', null, 6, sinPeso), serie('2027-01-05', null, 9, sinPeso),
])

test('con peso se grafica el 1RM estimado y se omiten los días sin él', () => {
  const puntos = puntosDeEjercicio(sesiones, 'Press de prueba')
  expect(puntos.unidad).toBe('kg')
  expect(puntos.puntos.map((p) => p.fecha)).toEqual(['2026-12-20', '2026-12-22', '2026-12-24', '2027-01-05', '2027-01-09'])
  expect(puntos.puntos[3].valor).toBeCloseTo(83.6)
})

test('sin peso se grafican las mejores reps', () => {
  expect(puntosDeEjercicio(sesiones, 'Barra de prueba')).toEqual({ unidad: 'reps', puntos: [{ fecha: '2027-01-05', valor: 9 }] })
})

test('la historia de la zona termina en la misma mejora que da el nivel y nunca baja', () => {
  const { pecho } = calcularMusculo(sesiones, { 'Press de prueba': { zona: 'pecho' } })
  expect(pecho.historia.map((p) => p.fecha)).toEqual(['2026-12-24', '2027-01-05', '2027-01-07', '2027-01-09'])
  expect(pecho.historia.at(-1)!.mejora).toBe(pecho.mejora)
  expect(pecho.mejora).toBeCloseTo(0.1)
})
