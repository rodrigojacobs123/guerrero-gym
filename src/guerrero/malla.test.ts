import { expect, test } from 'vitest'
import { calcularMezcla, conMargen, crearRejilla, MARGEN, uvMusculoso } from './malla'
import type { Campo, DatosZonas, Punto } from './tipos'

const cuadro = (x0: number, y0: number, x1: number, y1: number): Punto[] => [
  [x0, y0], [x1, y0], [x1, y1], [x0, y1],
]

const COLS = 20
const FILAS = 20
// Todo el cuerpo musculoso queda 0.05 más a la izquierda que el delgado.
const campo: Campo = {
  cols: COLS,
  filas: FILAS,
  datos: Array.from({ length: 21 * 21 }, () => [-0.05, 0]).flat(),
}
const DATOS: DatosZonas = {
  cabeza: [0.4, 0, 0.6, 0.15],
  zonas: { hombros: [cuadro(0.2, 0.25, 0.3, 0.35)], espalda: [cuadro(0.3, 0.6, 0.4, 0.7)] },
  campo,
}

const rejilla = crearRejilla(COLS, FILAS)
const vertice = (x: number, y: number) => Math.round(y * FILAS) * (COLS + 1) + Math.round(x * COLS)
const punto = (datos: Float32Array, i: number) => [datos[i * 2], datos[i * 2 + 1]]

const centroHombro = vertice(0.25, 0.3)
const centroEspalda = vertice(0.35, 0.65)
const centroCabeza = vertice(0.5, 0.1)

test('la rejilla cubre la ilustración completa', () => {
  expect(rejilla.posiciones.length).toBe(21 * 21 * 2)
  expect(rejilla.indices.length).toBe(20 * 20 * 6)
  expect(punto(rejilla.posiciones, 0)).toEqual([0, 0])
  expect(punto(rejilla.posiciones, 21 * 21 - 1)).toEqual([1, 1])
  expect(Math.max(...rejilla.indices)).toBe(21 * 21 - 1)
})

test('cada punto del cuerpo delgado busca su pareja en el musculoso', () => {
  const uv = uvMusculoso(rejilla, campo)
  expect(uv[centroHombro * 2]).toBeCloseTo(0.2)
  expect(uv[centroHombro * 2 + 1]).toBeCloseTo(0.3)
})

test('nivel 0 deja la ilustración delgada intacta', () => {
  const m = calcularMezcla(rejilla, DATOS, {})
  expect(Math.max(...m.mezcla)).toBe(0)
  expect([...m.posiciones]).toEqual([...rejilla.posiciones])
})

test('nivel 5 lleva la zona al lugar exacto de la musculosa', () => {
  const m = calcularMezcla(rejilla, DATOS, { hombros: 5 })
  expect(m.mezcla[centroHombro]).toBeCloseTo(1)
  expect(punto(m.posiciones, centroHombro)).toEqual(punto(uvMusculoso(rejilla, campo), centroHombro))
})

test('nivel 3 queda al 60 % y el contorno avanza en la misma proporción', () => {
  const m = calcularMezcla(rejilla, DATOS, { hombros: 3 })
  expect(m.mezcla[centroHombro]).toBeCloseTo(0.6)
  expect(m.posiciones[centroHombro * 2]).toBeCloseTo(0.25 - 0.6 * 0.05)
})

test('una zona no mueve a otra ni a la cabeza', () => {
  const m = calcularMezcla(rejilla, DATOS, { espalda: 5 })
  expect(m.mezcla[centroEspalda]).toBeCloseTo(1)
  for (const quieto of [centroHombro, centroCabeza]) {
    expect(m.mezcla[quieto]).toBe(0)
    expect(punto(m.posiciones, quieto)).toEqual(punto(rejilla.posiciones, quieto))
  }
})

test('el borde de una zona baja suave hasta cero', () => {
  const fina = crearRejilla(200, 200)
  const liso = { cols: 200, filas: 200, datos: new Array(201 * 201 * 2).fill(0) }
  const m = calcularMezcla(fina, { ...DATOS, campo: liso }, { hombros: 5 })
  const en = (x: number) => m.mezcla[60 * 201 + Math.round(x * 200)]
  expect(en(0.31)).toBeLessThan(1)
  expect(en(0.32)).toBeLessThan(en(0.31))
  expect(en(0.41)).toBe(0)
})

test('niveles inválidos se acotan', () => {
  expect(calcularMezcla(rejilla, DATOS, { hombros: 9 }).mezcla[centroHombro]).toBeCloseTo(1)
  expect(calcularMezcla(rejilla, DATOS, { hombros: -2 }).mezcla[centroHombro]).toBe(0)
  expect(calcularMezcla(rejilla, DATOS, { hombros: NaN }).mezcla[centroHombro]).toBe(0)
})

test('el margen del aura solo mueve la orilla', () => {
  const { posiciones } = calcularMezcla(rejilla, DATOS, { hombros: 5 })
  const amplia = conMargen(rejilla, posiciones)
  expect(amplia[0]).toBeCloseTo(-MARGEN)
  expect(amplia[21 * 21 * 2 - 1]).toBeCloseTo(1 + MARGEN)
  expect(punto(amplia, centroHombro)).toEqual(punto(posiciones, centroHombro))
})

test('la malla no se dobla sobre sí misma con el músculo al máximo', () => {
  const fina = crearRejilla(100, 100)
  const corrido = { cols: 100, filas: 100, datos: Array.from({ length: 101 * 101 }, () => [-0.05, 0]).flat() }
  const { posiciones: p } = calcularMezcla(fina, { ...DATOS, campo: corrido }, { hombros: 5, espalda: 5 })
  let volteados = 0
  for (let i = 0; i < fina.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => fina.indices[i + k] * 2)
    if ((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1]) <= 0) volteados++
  }
  expect(volteados).toBe(0)
})

test('la cabeza no cambia aunque una zona quede pegada a ella', () => {
  const pegada = { ...DATOS, zonas: { hombros: [cuadro(0.3, 0.12, 0.42, 0.3)] } }
  const m = calcularMezcla(rejilla, pegada, { hombros: 5 })
  expect(m.mezcla[vertice(0.45, 0.1)]).toBe(0)
  expect(m.mezcla[vertice(0.35, 0.25)]).toBeCloseTo(1)
})

test('una parte bloqueada no cambia aunque crezca la zona vecina', () => {
  const abdomen = cuadro(0.45, 0.4, 0.6, 0.55)
  const datos = { ...DATOS, zonas: { espalda: [cuadro(0.3, 0.35, 0.42, 0.6)] } }
  const dentro = vertice(0.5, 0.45)
  expect(calcularMezcla(rejilla, datos, { espalda: 5 }).mezcla[dentro]).toBeGreaterThan(0)
  const m = calcularMezcla(rejilla, { ...datos, bloqueadas: [abdomen] }, { espalda: 5 })
  expect(m.mezcla[dentro]).toBe(0)
  expect(m.mezcla[vertice(0.35, 0.45)]).toBeCloseTo(1)
})

test('un arte sin piernas marcadas se queda igual aunque ya tengan nivel', () => {
  const [sin, con] = [calcularMezcla(rejilla, DATOS, {}), calcularMezcla(rejilla, DATOS, { piernas: 5 })]
  expect([...con.posiciones]).toEqual([...sin.posiciones])
  expect(Math.max(...con.mezcla)).toBe(0)
})
