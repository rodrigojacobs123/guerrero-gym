import { expect, test } from 'vitest'
import { conDias } from '../../e2e/app'
import { anotados, conHabitos } from '../../e2e/datos'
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

test('el lunes nombra lo que falta de la semana pasada, y lleva a Hábitos si es uno de ellos', () => {
  const de = (n: number) => ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'].slice(0, n)
  const con = (gym: number, leer: number) => {
    let g = conHabitos(conDias(...de(gym)))
    g = anotados(g, 'leer', 1, ...de(leer))
    return anotados(anotados(g, 'agua', 2, ...de(6)), 'refresco', 1, ...de(5))
  }
  const avisos = (g: Guardado) => calcularAvisos(calcularEstado(aDatos(g), el('2027-01-11')), g).filter((a) => a.texto.startsWith('Marca'))
  expect(avisos(con(4, 3))).toEqual([{ texto: 'Marca el domingo hoy, si lo hiciste. Falta: ejercicio, Agua y Leer.', ir: 'habitos' }])
  expect(avisos(con(4, 2))).toEqual([]) // Leer ya no alcanza: no hay nada que salvar
  const conAgua = anotados(con(4, 4), 'agua', 2, '2027-01-10')
  expect(avisos(conAgua)).toEqual([{ texto: 'Marca el domingo hoy, si lo hiciste. Falta: ejercicio.' }])
})

test('varios días que ya no se pueden marcar van en un solo aviso', () => {
  const g = confirmarDiasPrevios(conExcel('2027-01-09T20:00:00', '2027-01-04', '2027-01-05', '2027-01-06'), [], el('2027-01-09'))
  expect(textos(g, '2027-01-09')).toEqual(['Tu Excel trae 3 entrenamientos sin marcar esta semana. Cuentan para tus récords, no para la semana.'])
})

test('antes del inicio explica por qué no se puede marcar', () => {
  expect(textos(VACIO, '2026-12-27')).toEqual(['Empiezas el lunes 28 de diciembre. Ese día se activa el botón.'])
  expect(textos(VACIO, '2026-12-28')).toEqual([])
})

test('si los recordatorios se apagaron solos, lo dice y lleva a Ajustes', () => {
  expect(calcularAvisos(calcularEstado(aDatos(VACIO), el('2027-01-05')), VACIO, true)).toEqual([
    { texto: 'Tus recordatorios se desactivaron. Tócame para reactivarlos en Ajustes.', ir: 'ajustes' },
  ])
})
