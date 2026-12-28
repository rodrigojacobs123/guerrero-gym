import { expect, test } from 'vitest'
import { borrarDias, conservarDias, fusionar } from '../excel/fusionar.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import type { Fecha } from '../reglas/tipos.ts'
import { aDatos, asignarZona, confirmarDiasPrevios, deshacer, marcar } from './acciones.ts'
import { VACIO, type Guardado } from './tipos.ts'
import { unir } from './unir.ts'

const lunes = new Date('2027-01-04T18:00:00Z')
const masTarde = new Date('2027-01-04T19:00:00Z')
const alFinal = new Date('2027-01-04T20:00:00Z')
const cargar = (g: Guardado, exportado: string, dias: Record<Fecha, number[]>): Guardado => ({
  ...g,
  historial: fusionar(g.historial, {
    exportado, series: Object.entries(dias).flatMap(([f, reps]) => reps.map((r) => serie(f, 60, r))),
  }).historial,
})
const fechas = (g: Guardado) => aDatos(g).marcas.map((m) => m.fecha)

const marcado = marcar(VACIO, '2027-01-04', lunes)
const enero = cargar(VACIO, '2027-01-04T08:00:00', { '2027-01-01': [8], '2027-01-03': [10] })
const sinDia = { ...enero, historial: borrarDias(enero.historial, ['2027-01-01'], masTarde) }
const conDia = { ...enero, historial: conservarDias(enero.historial, ['2027-01-01'], alFinal) }
const corregido = cargar(enero, '2027-01-04T12:00:00', { '2027-01-01': [9], '2027-01-03': [10] })
const copias: Guardado[] = [
  VACIO, marcado, deshacer(marcado, '2027-01-04', masTarde), marcar(marcado, '2027-01-03', masTarde),
  enero, sinDia, conDia, corregido,
  asignarZona(VACIO, 'Press de prueba', 'pecho', lunes), asignarZona(VACIO, 'Press de prueba', 'hombros', masTarde),
  confirmarDiasPrevios(VACIO, ['2026-12-28'], lunes), confirmarDiasPrevios(VACIO, ['2026-12-29'], masTarde),
]

test('unir da lo mismo en cualquier orden y repetirlo no cambia nada', () => {
  for (const a of copias) for (const b of copias) {
    const juntas = unir(a, b)
    expect(juntas).toEqual(unir(b, a))
    expect(unir(juntas, b)).toEqual(juntas)
    for (const c of copias) expect(unir(juntas, c)).toEqual(unir(a, unir(b, c)))
  }
})

test('no se pierde ninguna marca y un día deshecho no regresa', () => {
  const iphone = marcar(deshacer(marcado, '2027-01-04', masTarde), '2027-01-03', masTarde)
  expect(fechas(unir(marcado, iphone))).toEqual(['2027-01-03'])
})

test('un entrenamiento borrado no regresa desde la otra copia, salvo que vuelva en un export posterior', () => {
  expect(Object.keys(unir(enero, sinDia).historial.dias)).toEqual(['2027-01-03'])
  expect(unir(sinDia, corregido).historial.dias['2027-01-01'].series[0].reps).toBe(9)
  expect(unir(sinDia, corregido).historial.decisiones).toEqual({})
})

test('entre borrar y conservar gana la última decisión', () => {
  expect(Object.keys(unir(sinDia, conDia).historial.dias)).toContain('2027-01-01')
})

test('en zonas gana la última elección, y de los días previos se recuerda la primera confirmación', () => {
  expect(aDatos(unir(copias[9], copias[8])).tabla).toEqual({ 'Press de prueba': { zona: 'hombros' } })
  expect(unir(copias[11], copias[10]).cargaInicial).toBe(lunes.toISOString())
})

test('si se confirma otra vez en otro equipo, mandan los días de la primera confirmación', () => {
  const original = deshacer(marcar(confirmarDiasPrevios(VACIO, ['2026-12-28'], lunes), '2027-01-04', lunes), '2027-01-04', masTarde)
  const reinstalada = confirmarDiasPrevios(VACIO, ['2026-12-28', '2026-12-29', '2027-01-04'], alFinal)
  expect(fechas(unir(original, reinstalada))).toEqual(['2026-12-28'])
  expect(fechas(unir(reinstalada, original))).toEqual(['2026-12-28'])
})
