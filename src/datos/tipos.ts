import { HISTORIAL_VACIO, type Historial } from '../excel/fusionar.ts'
import type { Fecha, Marca, TablaZonas } from '../reglas/tipos.ts'

/** Momento en UTC, como lo da toISOString. Decide qué cambio es más reciente. */
export type Instante = string

/** Deshacer no quita el registro: queda como borrada, para que otro equipo no regrese el día. */
export type RegistroMarca = Marca & { cambiada: Instante; borrada: boolean }

export type ZonaAsignada = TablaZonas[string] & { cambiada: Instante }

/** Todo lo que la app guarda y sincroniza. Lo demás se calcula. El token va aparte y nunca se sube. */
export type Guardado = {
  version: 1
  marcas: Record<Fecha, RegistroMarca>
  historial: Historial
  zonas: Record<string, ZonaAsignada>
  /** Cuándo se confirmaron los días previos a la app. */
  cargaInicial: Instante | null
  /** Cuándo se restauró un respaldo por última vez. Entre dos copias, gana completa la restaurada más recientemente. */
  restaurado?: Instante
}

export const VACIO: Guardado = { version: 1, marcas: {}, historial: HISTORIAL_VACIO, zonas: {}, cargaInicial: null }
