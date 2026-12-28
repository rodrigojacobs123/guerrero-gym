// Datos inventados para las pruebas. Nunca lleva ejercicios ni pesos reales.
import type { Fecha, Serie } from './tipos.ts'

export const serie = (fecha: Fecha, peso: number | null, reps: number | null, extra: Partial<Serie> = {}): Serie =>
  ({ fecha, ejercicio: 'Press de prueba', tipo: 'Standard Set', peso, reps, rir: null, ...extra })
