import { expect, test } from 'vitest'
import { serie } from '../reglas/ayudas-pruebas.ts'
import type { Fecha, Marca } from '../reglas/tipos.ts'
import { borrarDias, conservarDias, debeExportar, diasSinMarcar, fusionar, HISTORIAL_VACIO, seriesDe } from './fusionar.ts'
import type { Carga } from './leer.ts'

const carga = (exportado: string, dias: Record<Fecha, number[]>): Carga =>
  ({ exportado, series: Object.entries(dias).flatMap(([fecha, reps]) => reps.map((r) => serie(fecha, 60, r))) })
const marcar = (...fechas: Fecha[]): Marca[] => fechas.map((fecha) => ({ fecha, creadaEl: fecha, origen: 'boton' }))
const uno = carga('2027-01-10T20:00:00', { '2027-01-04': [10, 10], '2027-01-06': [8] })
const luego = new Date('2027-01-20T18:00:00Z')
const guardado = fusionar(HISTORIAL_VACIO, uno).historial

test('cargar dos veces no cambia nada y conserva series idénticas', () => {
  expect(fusionar(HISTORIAL_VACIO, uno).nuevos).toEqual(['2027-01-04', '2027-01-06'])
  const segunda = fusionar(guardado, uno)
  expect(segunda).toMatchObject({ nuevos: [], cambiados: [], conservados: [], ausentes: [] })
  expect(segunda.historial).toEqual(guardado)
  expect(seriesDe(segunda.historial)).toHaveLength(3)
})

test('un día corregido se reemplaza completo, sin tocar el historial recibido', () => {
  const f = fusionar(guardado, carga('2027-01-17T20:00:00', { '2027-01-04': [12], '2027-01-06': [8] }))
  expect(f.cambiados).toEqual(['2027-01-04'])
  expect(f.historial.dias['2027-01-04'].series.map((s) => s.reps)).toEqual([12])
  expect(guardado.dias['2027-01-04'].series).toHaveLength(2)
})

test('un export viejo no pisa un día más reciente, pero agrega los que faltan', () => {
  const f = fusionar(guardado, carga('2027-01-04T16:03:25', { '2027-01-02': [5], '2027-01-04': [10] }))
  expect(f).toMatchObject({ nuevos: ['2027-01-02'], cambiados: [], conservados: ['2027-01-04'] })
  expect(f.historial.dias['2027-01-04'].series).toHaveLength(2)
  expect(debeExportar(f.historial, '2027-01-30')).toBe(false) // manda el export más reciente
})

test('el resultado es el mismo sin importar el orden de los archivos', () => {
  const viejo = carga('2027-01-04T16:03:25', { '2027-01-02': [5], '2027-01-04': [10] })
  const nuevoPrimero = fusionar(guardado, viejo).historial
  const viejoPrimero = fusionar(fusionar(HISTORIAL_VACIO, viejo).historial, uno).historial
  expect(viejoPrimero).toEqual(nuevoPrimero)
  expect(seriesDe(nuevoPrimero).map((s) => s.fecha)).toEqual(['2027-01-02', '2027-01-04', '2027-01-04', '2027-01-06'])
})

test('un día que desaparece se conserva hasta que el usuario lo borre', () => {
  const f = fusionar(guardado, carga('2027-01-17T20:00:00', { '2027-01-04': [10, 10] }))
  expect(f.ausentes).toEqual(['2027-01-06'])
  expect(Object.keys(f.historial.dias)).toHaveLength(2)
  expect(Object.keys(borrarDias(f.historial, f.ausentes, luego).dias)).toEqual(['2027-01-04'])
})

// En MacroFactor se movió el entrenamiento del día 5 al 6 entre un export y otro.
const antesDeMover = carga('2027-01-07T20:00:00', { '2027-01-04': [10], '2027-01-05': [8] })
const despuesDeMover = carga('2027-01-10T20:00:00', { '2027-01-04': [10], '2027-01-06': [8] })
const enOrden = (...cargas: Carga[]) => cargas.reduce((f, c) => fusionar(f.historial, c), fusionar(HISTORIAL_VACIO, cargas[0]))

test('un día que el export más reciente ya no trae se pregunta igual en cualquier orden', () => {
  const [a, b] = [enOrden(antesDeMover, despuesDeMover), enOrden(despuesDeMover, antesDeMover)]
  expect(a.ausentes).toEqual(['2027-01-05'])
  expect(b.ausentes).toEqual(['2027-01-05'])
  expect(b.nuevos).toEqual([])
  expect(b.historial).toEqual(a.historial)
})

test('un día borrado no regresa con un export viejo, pero sí con uno más nuevo que lo traiga', () => {
  const borrado = borrarDias(enOrden(antesDeMover, despuesDeMover).historial, ['2027-01-05'], luego)
  const otraVez = fusionar(borrado, antesDeMover)
  expect(otraVez).toMatchObject({ nuevos: [], ausentes: [] })
  expect(Object.keys(otraVez.historial.dias)).toEqual(['2027-01-04', '2027-01-06'])
  expect(fusionar(borrado, carga('2027-01-12T20:00:00', { '2027-01-05': [9] })).nuevos).toEqual(['2027-01-05'])
})

test('un día que el usuario decidió conservar no se vuelve a preguntar', () => {
  const conservado = conservarDias(enOrden(antesDeMover, despuesDeMover).historial, ['2027-01-05'], luego)
  const f = fusionar(conservado, carga('2027-01-12T20:00:00', { '2027-01-04': [10], '2027-01-06': [8] }))
  expect(f.ausentes).toEqual([])
  expect(Object.keys(f.historial.dias)).toContain('2027-01-05')
})

test('lo que queda fuera del rango del archivo no se reporta como ausente', () => {
  expect(fusionar(guardado, carga('2027-02-07T20:00:00', { '2027-01-12': [10] })).ausentes).toEqual([])
})

test('avisa a los 21 días del último export y propone los días sin marcar', () => {
  const { historial } = fusionar(HISTORIAL_VACIO, carga('2027-01-10T20:00:00', { '2026-12-20': [5], '2027-01-04': [5], '2027-01-06': [5] }))
  expect([debeExportar(historial, '2027-01-30'), debeExportar(historial, '2027-01-31')]).toEqual([false, true])
  expect(debeExportar(HISTORIAL_VACIO, '2027-01-31')).toBe(false)
  expect(diasSinMarcar(historial, marcar('2027-01-04'))).toEqual(['2027-01-06'])
})

test('cada decisión guarda cuándo se tomó, siempre después de la anterior', () => {
  const primera = borrarDias(guardado, ['2027-01-04'], luego)
  expect(primera.decisiones['2027-01-04']).toMatchObject({ accion: 'borrar', cambiada: luego.toISOString() })
  const segunda = conservarDias(primera, ['2027-01-04'], luego)
  expect(segunda.decisiones['2027-01-04'].cambiada > luego.toISOString()).toBe(true)
})
