import { asignarZona, confirmarDiasPrevios } from '../src/datos/acciones.ts'
import { anotar, crearHabito } from '../src/datos/habitos.ts'
import type { Guardado } from '../src/datos/tipos.ts'
import { fusionar } from '../src/excel/fusionar.ts'
import { serie } from '../src/reglas/ayudas-pruebas.ts'
import { sumarDias } from '../src/reglas/fechas.ts'
import { conDias, enMexico } from './app.ts'

const PRESS = 'Press de prueba'
const de = (ejercicio: string) => ({ ejercicio })

/** Un mes inventado con avance en pecho, dominadas sin peso y antebrazo con reps altas. */
export function mesInventado(): Guardado {
  const ahora = enMexico('2027-01-18')
  let g = conDias('2026-12-28', '2026-12-29', '2026-12-30', '2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12')
  g = asignarZona(g, PRESS, 'pecho', ahora)
  g = asignarZona(g, 'Aperturas inventadas', 'pecho', ahora)
  g = asignarZona(g, 'Curl de muñeca inventado', 'antebrazo', ahora)
  g = { ...g, zonas: { ...g.zonas, 'Barra inventada': { zona: 'espalda', soloRecords: true, cambiada: ahora.toISOString() } } }
  const { historial } = fusionar(g.historial, {
    exportado: '2027-01-17T20:00:00',
    series: [
      ...(['2026-12-20', '2026-12-22', '2026-12-24'] as const).map((f) => serie(f, 60, 8)),
      serie('2026-12-28', 61, 8), serie('2027-01-02', 62.5, 8), serie('2027-01-05', 62.5, 9), serie('2027-01-08', 65, 8), serie('2027-01-12', 67.5, 8),
      serie('2027-01-12', 20, 10, de('Aperturas inventadas')),
      serie('2027-01-05', null, 6, de('Barra inventada')), serie('2027-01-12', null, 8, de('Barra inventada')),
      serie('2027-01-12', 10, 20, de('Curl de muñeca inventado')),
    ],
  })
  return confirmarDiasPrevios({ ...g, historial }, [], ahora)
}

/** Los 5 días de cada una de las primeras semanas: una semana, un punto. */
export const semanasCumplidas = (semanas: number): Guardado =>
  conDias(...Array.from({ length: semanas }, (_, s) => [0, 1, 2, 3, 4].map((d) => sumarDias('2026-12-28', s * 7 + d))).flat())

/** Hábitos inventados de las tres clases, vigentes desde la primera semana. */
export function conHabitos(g: Guardado = conDias()): Guardado {
  const antes = enMexico('2026-12-23')
  g = crearHabito(g, 'leer', { nombre: 'Leer', clase: 'hecho', dias: 4 }, antes)
  g = crearHabito(g, 'agua', { nombre: 'Agua', clase: 'cantidad', dias: 7, cantidad: 2, unidad: 'L' }, antes)
  return crearHabito(g, 'refresco', { nombre: 'Sin refresco', clase: 'evitar', dias: 5 }, antes)
}

/** Anota cada día en su día. */
export const anotados = (g: Guardado, id: string, total: number, ...fechas: string[]): Guardado =>
  fechas.reduce((previo, fecha) => anotar(previo, id, fecha, total, enMexico(fecha)), g)
