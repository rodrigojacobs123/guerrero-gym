import type { Fecha, Sesion } from '../reglas/tipos.ts'

export type Punto = { fecha: Fecha; valor: number }

/** Con peso, el 1RM estimado de cada sesión; sin peso (dominadas), las mejores reps. */
export function puntosDeEjercicio(sesiones: Sesion[], ejercicio: string): { unidad: 'kg' | 'reps'; puntos: Punto[] } {
  const suyas = sesiones.filter((s) => s.ejercicio === ejercicio)
  if (suyas.every((s) => s.pesoMaximo === null)) {
    return { unidad: 'reps', puntos: suyas.map((s) => ({ fecha: s.fecha, valor: Math.max(...s.series.map((x) => x.reps)) })) }
  }
  return { unidad: 'kg', puntos: suyas.flatMap(({ fecha, mejor1RM }) => (mejor1RM === null ? [] : [{ fecha, valor: mejor1RM }])) }
}
