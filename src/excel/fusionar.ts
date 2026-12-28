import { REGLAS, type Reglas } from '../reglas/config.ts'
import { diasEntre } from '../reglas/fechas.ts'
import type { Fecha, Marca, Serie } from '../reglas/tipos.ts'
import type { Carga } from './leer.ts'

/** Todo lo cargado hasta hoy, un registro por día. exportado dice de qué export salió ese día. */
export type Historial = {
  dias: Record<Fecha, { exportado: string; series: Serie[] }>
  /** Día del export más reciente. */
  cubiertoHasta: Fecha | null
}

export type Fusion = {
  historial: Historial
  nuevos: Fecha[]
  cambiados: Fecha[]
  /** El archivo los trae distintos, pero lo guardado es más reciente y se queda. */
  conservados: Fecha[]
  /** Guardados antes y ya no vienen en el archivo. Se quedan hasta que el usuario decida. */
  ausentes: Fecha[]
}

export const HISTORIAL_VACIO: Historial = { dias: {}, cubiertoHasta: null }

const mayor = (a: string | null, b: string) => (a !== null && a > b ? a : b)

/** Reemplaza días completos. No busca series duplicadas: hay series reales idénticas. */
export function fusionar(historial: Historial, { series, exportado }: Carga): Fusion {
  const delArchivo = new Map<Fecha, Serie[]>()
  for (const s of series) delArchivo.set(s.fecha, [...(delArchivo.get(s.fecha) ?? []), s])
  const fechas = [...delArchivo.keys()].sort()

  const dias = { ...historial.dias }
  const nuevos: Fecha[] = []
  const cambiados: Fecha[] = []
  const conservados: Fecha[] = []
  for (const fecha of fechas) {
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
  }

  const ultimoCubierto = exportado.slice(0, 10)
  const ausentes = Object.keys(historial.dias)
    .filter((f) => f >= fechas[0] && f <= ultimoCubierto && !delArchivo.has(f) && historial.dias[f].exportado < exportado)
    .sort()
  return { historial: { dias, cubiertoHasta: mayor(historial.cubiertoHasta, ultimoCubierto) }, nuevos, cambiados, conservados, ausentes }
}

export function borrarDias(historial: Historial, fechas: Fecha[]): Historial {
  return { ...historial, dias: Object.fromEntries(Object.entries(historial.dias).filter(([fecha]) => !fechas.includes(fecha))) }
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
  return historial.cubiertoHasta !== null && diasEntre(historial.cubiertoHasta, hoy) >= reglas.diasParaAvisarExport
}
