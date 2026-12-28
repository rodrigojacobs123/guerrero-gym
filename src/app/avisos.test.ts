import { expect, test } from 'vitest'
import { confirmarDiasPrevios } from '../datos/acciones'
import { VACIO, type Guardado } from '../datos/tipos'
import { aDatos } from '../datos/acciones'
import { fusionar } from '../excel/fusionar'
import { serie } from '../reglas/ayudas-pruebas'
import { calcularEstado } from '../reglas/estado'
import { calcularAvisos } from './avisos'

const el = (fecha: string) => new Date(`${fecha}T18:00:00-06:00`)
const textos = (g: Guardado, hoy: string) => calcularAvisos(calcularEstado(aDatos(g), el(hoy)), g).map((a) => a.texto)
const conExcel = (exportado: string, ...fechas: string[]): Guardado =>
  ({ ...VACIO, historial: fusionar(VACIO.historial, { exportado, series: fechas.map((f) => serie(f, 60, 8)) }).historial })

test('sin datos no hay avisos', () => expect(textos(VACIO, '2027-01-05')).toEqual([]))

test('avisa a los 21 días de no subir el Excel', () => {
  const g = confirmarDiasPrevios(conExcel('2027-01-03T20:00:00', '2026-12-20'), [], el('2027-01-03'))
  expect(textos(g, '2027-01-23')).toEqual([])
  expect(textos(g, '2027-01-24')).toEqual(['Sube tu Excel esta semana: MacroFactor solo exporta las últimas 4.'])
})

test('antes de la carga inicial pide confirmar; después avisa solo de la semana en curso', () => {
  const g = conExcel('2027-01-08T20:00:00', '2027-01-02', '2027-01-05', '2027-01-07')
  expect(textos(g, '2027-01-08')).toEqual(['Confirma los días que fuiste al gym antes de tener la app.'])
  expect(textos(confirmarDiasPrevios(g, [], el('2027-01-08')), '2027-01-08')).toEqual([
    'Tu Excel trae un entrenamiento del martes 5 de enero sin marcar. Cuenta para tus récords, no para la semana.',
    'Tu Excel trae un entrenamiento del jueves 7 de enero. Márcalo si fuiste al gym.',
  ])
})
