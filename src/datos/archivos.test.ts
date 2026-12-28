import { expect, test } from 'vitest'
import { fusionar } from '../excel/fusionar.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import { asignarZona, confirmarDiasPrevios } from './acciones.ts'
import { juntar, repartir } from './archivos.ts'
import { VACIO } from './tipos.ts'

const lunes = new Date('2027-01-04T18:00:00Z')
const lleno = {
  ...asignarZona(confirmarDiasPrevios(VACIO, ['2026-12-28'], lunes), 'Press de prueba', 'pecho', lunes),
  historial: fusionar(VACIO.historial, {
    exportado: '2027-01-04T08:00:00', series: [serie('2026-12-28', 60, 8), serie('2027-01-02', 62.5, 8)],
  }).historial,
}

test('repartir y juntar devuelve lo mismo, con un archivo por mes', () => {
  const archivos = repartir(lleno)
  expect(Object.keys(archivos).sort()).toEqual([
    'datos/entrenamientos/2026-12.json', 'datos/entrenamientos/2027-01.json',
    'datos/exports.json', 'datos/marcas.json', 'datos/zonas.json',
  ])
  expect(juntar(JSON.parse(JSON.stringify(archivos)))).toEqual(lleno)
})

test('sin datos no hay archivos, y sin archivos no hay datos', () => {
  expect(repartir(VACIO)).toEqual({})
  expect(juntar({})).toEqual(VACIO)
})

test('ignora archivos que no conoce y rechaza los que no entiende', () => {
  expect(juntar({ 'datos/notas.json': { hola: 1 } })).toEqual(VACIO)
  expect(() => juntar({ 'datos/marcas.json': { version: 2, marcas: {} } })).toThrow(/versión más nueva/)
  for (const roto of [null, [], 'texto', { version: 1 }, { version: 1, marcas: [] }])
    expect(() => juntar({ 'datos/marcas.json': roto })).toThrow('datos/marcas.json está dañado')
})

test('rechaza registros sin una fecha de cambio válida: ganarían siempre al unir', () => {
  for (const cambiada of [undefined, '', 'ayer', 5]) {
    expect(() => juntar({ 'datos/zonas.json': { version: 1, zonas: { X: { zona: 'pecho', cambiada } } } })).toThrow('datos/zonas.json está dañado')
    expect(() => juntar({ 'datos/marcas.json': { version: 1, marcas: { '2027-01-04': { cambiada } } } })).toThrow('datos/marcas.json está dañado')
  }
})
