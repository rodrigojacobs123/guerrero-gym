import { REGLAS, type Reglas } from '../reglas/config.ts'
import { diasEntre, instante } from '../reglas/fechas.ts'
import type { Fecha, Marca, Serie } from '../reglas/tipos.ts'
import type { Carga } from './leer.ts'

/** Todo lo cargado hasta hoy. Es lo que se guarda, junto con las marcas y la tabla de zonas. */
export type Historial = {
  /** Un registro por día. exportado dice de qué export salió. */
  dias: Record<Fecha, { exportado: string; series: Serie[] }>
  /** Qué días cubre cada archivo cargado, del más viejo al más reciente. */
  exports: { desde: Fecha; exportado: string }[]
  /** Lo que el usuario decidió sobre días que desaparecieron de MacroFactor. */
  decisiones: Record<Fecha, Decision>
}

/** momento: último export que se conocía al decidir. cambiada: cuándo se decidió. */
export type Decision = { accion: 'borrar' | 'conservar'; momento: string; cambiada: string }

export type Fusion = {
  historial: Historial
  nuevos: Fecha[]
  cambiados: Fecha[]
  /** El archivo los trae distintos, pero lo guardado es más reciente y se queda. */
  conservados: Fecha[]
  /** Guardados, pero un export más reciente ya no los trae. Se quedan hasta que el usuario decida. */
  ausentes: Fecha[]
}

export const HISTORIAL_VACIO: Historial = { dias: {}, exports: [], decisiones: {} }

const ultimoExport = (historial: Historial) => historial.exports.at(-1)?.exportado ?? ''

function buscarAusentes({ dias, exports, decisiones }: Historial): Fecha[] {
  return Object.keys(dias).filter((fecha) => decisiones[fecha]?.accion !== 'conservar' && exports.some(
    (e) => e.desde <= fecha && fecha <= e.exportado.slice(0, 10) && e.exportado > dias[fecha].exportado,
  )).sort()
}

/** Reemplaza días completos y da lo mismo en cualquier orden de carga. No busca series duplicadas: hay series reales idénticas. */
export function fusionar(historial: Historial, { series, exportado }: Carga): Fusion {
  const delArchivo = new Map<Fecha, Serie[]>()
  for (const s of series) delArchivo.set(s.fecha, [...(delArchivo.get(s.fecha) ?? []), s])
  const fechas = [...delArchivo.keys()].sort()

  const dias = { ...historial.dias }
  const decisiones = { ...historial.decisiones }
  const nuevos: Fecha[] = []
  const cambiados: Fecha[] = []
  const conservados: Fecha[] = []
  for (const fecha of fechas) {
    const decision = decisiones[fecha]
    if (decision?.accion === 'borrar' && decision.momento >= exportado) continue
    const traidas = delArchivo.get(fecha)!
    const guardado = dias[fecha]
    const iguales = guardado && JSON.stringify(guardado.series) === JSON.stringify(traidas)
    if (guardado && guardado.exportado > exportado) {
      if (!iguales) conservados.push(fecha)
      continue
    }
    if (!guardado) nuevos.push(fecha)
    else if (!iguales) cambiados.push(fecha)
    dias[fecha] = { exportado, series: traidas }
    if (decision && decision.momento < exportado) delete decisiones[fecha] // volvió a aparecer: ya no hay duda
  }

  const exports = [...historial.exports.filter((e) => e.exportado !== exportado), { desde: fechas[0], exportado }]
    .sort((a, b) => a.exportado.localeCompare(b.exportado))
  const resultado = { dias, exports, decisiones }
  const ausentes = buscarAusentes(resultado)
  return { historial: resultado, nuevos: nuevos.filter((f) => !ausentes.includes(f)), cambiados, conservados, ausentes }
}

function decidir(historial: Historial, fechas: Fecha[], accion: Decision['accion'], ahora: Date): Historial {
  const nuevas = Object.fromEntries(fechas.map((fecha) => [fecha, {
    accion, momento: ultimoExport(historial), cambiada: instante(ahora, historial.decisiones[fecha]?.cambiada),
  }]))
  return { ...historial, decisiones: { ...historial.decisiones, ...nuevas } }
}

/** Quita esos días. Un export viejo no los regresa; uno más reciente que los traiga, sí. */
export function borrarDias(historial: Historial, fechas: Fecha[], ahora: Date): Historial {
  const dias = Object.fromEntries(Object.entries(historial.dias).filter(([fecha]) => !fechas.includes(fecha)))
  return decidir({ ...historial, dias }, fechas, 'borrar', ahora)
}

/** Deja esos días aunque MacroFactor ya no los traiga, y no vuelve a preguntar. */
export function conservarDias(historial: Historial, fechas: Fecha[], ahora: Date): Historial {
  return decidir(historial, fechas, 'conservar', ahora)
}

export function seriesDe(historial: Historial): Serie[] {
  return Object.keys(historial.dias).sort().flatMap((fecha) => historial.dias[fecha].series)
}

/** Días con entrenamiento desde el inicio que no están marcados. Sin marcas, es la propuesta del primer uso. */
export function diasSinMarcar(historial: Historial, marcas: Marca[], reglas: Reglas = REGLAS): Fecha[] {
  const marcados = new Set(marcas.map((m) => m.fecha))
  return Object.keys(historial.dias).filter((f) => f >= reglas.inicio && !marcados.has(f)).sort()
}

/** MacroFactor solo exporta 4 semanas: hay que subir otro archivo antes de que se pierdan días. */
export function debeExportar(historial: Historial, hoy: Fecha, reglas: Reglas = REGLAS): boolean {
  const ultimo = ultimoExport(historial)
  return ultimo !== '' && diasEntre(ultimo.slice(0, 10), hoy) >= reglas.diasParaAvisarExport
}
