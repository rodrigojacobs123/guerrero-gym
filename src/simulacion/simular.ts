import { aDatos, asignarZona, cambiarActividades, marcar } from '../datos/acciones.ts'
import { VACIO, type Guardado } from '../datos/tipos.ts'
import { fusionar } from '../excel/fusionar.ts'
import { evaluarSemanas } from '../reglas/asistencia.ts'
import { REGLAS } from '../reglas/config.ts'
import { fechaMexico, lunesDe, sumarDias } from '../reglas/fechas.ts'
import { calcularProgreso } from '../reglas/progreso.ts'
import type { Fecha, Serie, Zona } from '../reglas/tipos.ts'

/** Un año inventado. Nunca sale de la memoria. */
export type Simulada = { guardado: Guardado; ahora: Date }

const DIAS = { cumplida: REGLAS.metaDias, incumplida: 2 }
/** Días que además llevan cardio, solo en las semanas cumplidas: hacen crecer las piernas. */
const DIAS_CON_CARDIO = 2
const MEJORA_POR_SEMANA = 0.015
/** Un ejercicio por zona de pesas, con su peso de la primera semana. */
const EJERCICIOS: Record<Exclude<Zona, 'piernas'>, [nombre: string, kg: number]> = {
  pecho: ['Press simulado', 60],
  espalda: ['Remo simulado', 55],
  hombros: ['Press de hombro simulado', 35],
  biceps: ['Curl simulado', 25],
  triceps: ['Extensión simulada', 30],
  antebrazo: ['Curl de muñeca simulado', 20],
  trapecio: ['Encogimientos simulados', 70],
}

const mediodia = (fecha: Fecha) => new Date(`${fecha}T18:00:00Z`) // 12:00 en México
const INICIO = mediodia(REGLAS.inicio)

export const AL_EMPEZAR: Simulada = {
  ahora: INICIO,
  guardado: (Object.keys(EJERCICIOS) as (keyof typeof EJERCICIOS)[]).reduce((g, zona) => asignarZona(g, EJERCICIOS[zona][0], zona, INICIO), VACIO),
}

const progreso = ({ guardado, ahora }: Simulada) => {
  const semanas = evaluarSemanas(aDatos(guardado).marcas, fechaMexico(ahora))
  return { ...calcularProgreso(semanas), cumplidas: semanas.filter((s) => s.estado === 'cumplida').length }
}

/** Vive la semana en curso con las acciones reales y se detiene el lunes siguiente. */
export function avanzar(s: Simulada, semana: 'cumplida' | 'incumplida'): Simulada {
  const lunes = lunesDe(fechaMexico(s.ahora))
  const fechas = Array.from({ length: DIAS[semana] }, (_, i) => sumarDias(lunes, i))
  // Solo se mejora en las semanas cumplidas: en una fallada se repite el peso de la anterior.
  const avance = 1 + MEJORA_POR_SEMANA * (progreso(s).cumplidas - (semana === 'cumplida' ? 0 : 1))
  const series: Serie[] = fechas.flatMap((fecha) => Object.values(EJERCICIOS).map(([ejercicio, kg]) =>
    ({ fecha, ejercicio, tipo: 'Standard Set', peso: kg * Math.max(1, avance), reps: 8, rir: 2 })))
  const marcado = fechas.reduce((g, fecha) => marcar(g, fecha, mediodia(fecha)), s.guardado)
  const conCardio = semana === 'cumplida' ? fechas.slice(0, DIAS_CON_CARDIO) : []
  const activo = conCardio.reduce((g, fecha) => cambiarActividades(g, fecha, ['gym', 'cardio'], mediodia(fecha)), marcado)
  const { historial } = fusionar(marcado.historial, { series, exportado: `${sumarDias(lunes, 6)}T20:00:00` })
  return { guardado: { ...activo, historial }, ahora: mediodia(sumarDias(lunes, 7)) }
}

/** Cumple semanas hasta alcanzar esa forma. Si ya la tiene o no existe, no cambia nada. */
export function hastaForma(s: Simulada, forma: number): Simulada {
  if (forma > REGLAS.umbralesForma.length) return s
  let actual = s
  while (progreso(actual).forma < forma) actual = avanzar(actual, 'cumplida')
  return actual
}
