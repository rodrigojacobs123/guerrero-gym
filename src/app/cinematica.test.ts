import { describe, expect, test } from 'vitest'
import { cinematicaPendiente, formasPorBajar, formaVisible, textoDeEspera } from './cinematica'

test.each([
  [2, [1], 1],
  [2, [1, 2], 2],
  [2, [1, 2, 3], 2],
  [4, [1, 2, 4], 4],
  [4, [1, 3], 3],
  [1, [], 1],
])('alcanzada %i con arte de %j muestra la %i', (alcanzada, conArte, esperada) => {
  expect(formaVisible(alcanzada, conArte)).toBe(esperada)
})

test.each([
  [1, 1, 1, null],
  [2, 1, 1, null], // falta su arte: espera
  [2, 2, 1, 2],
  [2, 2, 2, null],
  [4, 4, 2, 4], // se saltó la 3: solo la última
  [4, 3, 2, null], // espera el arte de la 4
])('alcanzada %i, visible %i, vista %i: pendiente %s', (alcanzada, visible, vista, esperada) => {
  expect(cinematicaPendiente(alcanzada, visible, vista)).toBe(esperada)
})

test.each([
  [1, 4, [1]],
  [1, 3, [1]],
  [1, 2, [1, 2]],
  [3, 8, [3, 2, 1]],
  [5, 1, [5, 4, 3, 2, 1, 6]],
  [6, null, [6, 5, 4, 3, 2, 1]],
])('en la forma %i, a %s puntos de la siguiente, baja %j', (alcanzada, faltan, esperadas) => {
  expect(formasPorBajar(alcanzada, faltan)).toEqual(esperadas)
})

describe('lo que se dice mientras falta el arte', () => {
  const caso = { alcanzada: 2, visible: 1, descargando: false, buscada: false, conToken: true }
  test('sin internet', () => expect(textoDeEspera(caso)).toBe('Alcanzaste la forma 2. Conéctate a internet para verla.'))
  test('bajando', () => expect(textoDeEspera({ ...caso, descargando: true })).toBe('Alcanzaste la forma 2. Descargando su dibujo…'))
  test('no está en el repositorio', () => expect(textoDeEspera({ ...caso, buscada: true })).toBe('Alcanzaste la forma 2. Su dibujo todavía no está en tu repositorio.'))
  test('sin token', () => expect(textoDeEspera({ ...caso, conToken: false })).toBe('Alcanzaste la forma 2. Conecta tu repositorio en Ajustes para verla.'))
  test('ya se ve', () => expect(textoDeEspera({ ...caso, visible: 2 })).toBeNull())
})
