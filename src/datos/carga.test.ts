import { expect, test } from 'vitest'
import type { Carga } from '../excel/leer.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import type { Fecha } from '../reglas/tipos.ts'
import { asignarZona } from './acciones.ts'
import { aplicarCarga, prepararCarga } from './carga.ts'
import { VACIO } from './tipos.ts'

const ahora = new Date('2027-01-20T18:00:00Z')
const carga = (exportado: string, dias: Record<Fecha, number>): Carga =>
  ({ exportado, series: Object.entries(dias).map(([f, reps]) => serie(f, 60, reps)) })
const viejo = carga('2027-01-06T20:00:00', { '2027-01-04': 8, '2027-01-05': 8 })
const nuevo = carga('2027-01-10T20:00:00', { '2027-01-04': 9, '2027-01-07': 8 })
const conZona = asignarZona(VACIO, 'Press de prueba', 'pecho', ahora)
const guardado = aplicarCarga(conZona, [viejo], {}, {}, ahora)

test('resume varios archivos juntos, en cualquier orden, sin cambiar nada', () => {
  const esperado = { nuevos: ['2027-01-07'], cambiados: ['2027-01-04'], ausentes: ['2027-01-05'], sinZona: [] }
  expect(prepararCarga(guardado, [viejo, nuevo])).toMatchObject(esperado)
  expect(prepararCarga(guardado, [nuevo, viejo])).toMatchObject(esperado)
  expect(Object.keys(guardado.historial.dias)).toEqual(['2027-01-04', '2027-01-05'])
})

test('repetir el mismo archivo no trae nada', () => {
  expect(prepararCarga(guardado, [viejo])).toEqual({ nuevos: [], cambiados: [], ausentes: [], sinZona: [] })
})

test('pide zona solo para los ejercicios que no conoce', () => {
  expect(prepararCarga(VACIO, [viejo]).sinZona).toEqual(['Press de prueba'])
})

test('aplica zonas y decisiones junto con los días', () => {
  const g = aplicarCarga(guardado, [nuevo], { 'Otro ejercicio': null }, { '2027-01-05': 'borrar' }, ahora)
  expect(Object.keys(g.historial.dias).sort()).toEqual(['2027-01-04', '2027-01-07'])
  expect(g.zonas['Otro ejercicio'].zona).toBeNull()
  expect(prepararCarga(g, [viejo, nuevo]).ausentes).toEqual([])
  const conservado = aplicarCarga(guardado, [nuevo], {}, { '2027-01-05': 'conservar' }, ahora)
  expect(prepararCarga(conservado, [nuevo]).ausentes).toEqual([])
  expect(Object.keys(conservado.historial.dias)).toContain('2027-01-05')
})
