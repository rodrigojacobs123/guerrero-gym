import { borrarDias, conservarDias, fusionar, seriesDe, type Decision, type Historial } from '../excel/fusionar.ts'
import type { Carga } from '../excel/leer.ts'
import { agruparSesiones } from '../reglas/records.ts'
import type { Fecha, Zona } from '../reglas/tipos.ts'
import { asignarZona } from './acciones.ts'
import type { Guardado } from './tipos.ts'
import { comoTexto } from './unir.ts'

export type VistaPrevia = {
  nuevos: Fecha[]
  cambiados: Fecha[]
  /** Guardados, pero el export más reciente ya no los trae. */
  ausentes: Fecha[]
  sinZona: string[]
}

function fusionarTodas(historial: Historial, cargas: Carga[]) {
  let ausentes: Fecha[] = []
  for (const carga of cargas) ({ historial, ausentes } = fusionar(historial, carga))
  return { historial, ausentes }
}

/** Qué pasaría al guardar esos archivos juntos. No cambia nada. */
export function prepararCarga(g: Guardado, cargas: Carga[]): VistaPrevia {
  const { historial, ausentes } = fusionarTodas(g.historial, cargas)
  const antes = g.historial.dias
  const fechas = Object.keys(historial.dias).filter((f) => !ausentes.includes(f)).sort()
  const ejercicios = new Set(agruparSesiones(seriesDe(historial)).map((s) => s.ejercicio))
  return {
    nuevos: fechas.filter((f) => !Object.hasOwn(antes, f)),
    cambiados: fechas.filter((f) => Object.hasOwn(antes, f) && comoTexto(antes[f].series) !== comoTexto(historial.dias[f].series)),
    ausentes,
    sinZona: [...ejercicios].filter((e) => !Object.hasOwn(g.zonas, e)).sort(),
  }
}

export function aplicarCarga(
  g: Guardado, cargas: Carga[], zonas: Record<string, Zona | null>, decisiones: Record<Fecha, Decision['accion']>, ahora: Date,
): Guardado {
  const elegidos = (accion: Decision['accion']) => Object.keys(decisiones).filter((f) => decisiones[f] === accion)
  let { historial } = fusionarTodas(g.historial, cargas)
  historial = borrarDias(historial, elegidos('borrar'), ahora)
  historial = conservarDias(historial, elegidos('conservar'), ahora)
  return Object.entries(zonas).reduce((previo, [ejercicio, zona]) => asignarZona(previo, ejercicio, zona, ahora), { ...g, historial })
}
