/** Día en México, como 'AAAA-MM-DD'. Se puede comparar y ordenar como texto. */
export type Fecha = string

export type Marca = {
  fecha: Fecha
  /** Día en que se tocó el botón: una marca de ayer solo se deshace ese mismo día. */
  creadaEl: Fecha
  origen: 'boton' | 'inicial'
}

export type Semana = {
  numero: number
  lunes: Fecha
  dias: number
  estado: 'cumplida' | 'incumplida' | 'pendiente' | 'en curso'
}

export type Serie = {
  fecha: Fecha
  ejercicio: string
  /** Como viene de MacroFactor: 'Standard Set', 'Warm-Up Set'... */
  tipo: string
  peso: number | null
  reps: number | null
  rir: number | null
}

/** Un ejercicio en una fecha, sin calentamiento, con reps enteras y pesos unificados. */
export type Sesion = {
  fecha: Fecha
  ejercicio: string
  series: { peso: number | null; reps: number }[]
  pesoMaximo: number | null
  mejor1RM: number | null
}

export type RecordPersonal = {
  fecha: Fecha
  ejercicio: string
  tipo: 'peso' | 'reps' | '1rm'
  antes: number
  ahora: number
  /** En récords de reps, el peso con que se hicieron; null si es sin peso. */
  peso: number | null
}

export const ZONAS = ['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'antebrazo', 'trapecio'] as const
export type Zona = (typeof ZONAS)[number]

/** A qué zona cuenta cada ejercicio. zona null: pierna y abdomen, dan récords pero no músculo. */
export type TablaZonas = Record<string, { zona: Zona | null; soloRecords?: boolean }>

export type MusculoZona = {
  /** De 0 a 5, sin restar semanas incumplidas. */
  nivelGanado: number
  /** La mayor alcanzada, como fracción (0.03 es 3 %). null si aún no se puede calcular. */
  mejora: number | null
  /** La mejora alcanzada en cada fecha con entrenamiento, desde que hay base. Nunca baja. */
  historia: { fecha: Fecha; mejora: number }[]
  ejercicios: { ejercicio: string; sesiones: number; mejora: number | null }[]
  /** El último día que se entrenó la zona, todo pasó de 15 reps: así su nivel no puede subir. */
  repsAltas: boolean
}
