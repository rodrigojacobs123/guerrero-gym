import { REGLAS, type Reglas } from './config.ts'
import type { RecordPersonal, Serie, Sesion } from './tipos.ts'

export const CALENTAMIENTO = 'Warm-Up Set'
const MARGEN = 1e-9 // las cuentas con decimales nunca salen exactas

/** Fórmula de Epley. Con 1 rep es el peso; con demasiadas reps no se puede estimar. */
export function estimar1RM(peso: number, reps: number, reglas: Reglas = REGLAS): number | null {
  if (reps < 1 || reps > reglas.repsMaximas1RM) return null
  return reps === 1 ? peso : peso * (1 + reps / 30)
}

const maximo = (valores: number[]) => (valores.length > 0 ? Math.max(...valores) : null)

/** Junta las series por ejercicio y fecha, de la más antigua a la más reciente. */
export function agruparSesiones(series: Serie[], reglas: Reglas = REGLAS): Sesion[] {
  const pesosVistos = new Map<string, number[]>()
  // 49.895 y 49.896 kg son las mismas 110 libras: se usa siempre el primer valor visto.
  const unificar = (ejercicio: string, peso: number | null) => {
    if (!peso || peso <= 0) return null
    const vistos = pesosVistos.get(ejercicio) ?? []
    pesosVistos.set(ejercicio, vistos)
    const igual = vistos.find((v) => Math.abs(v - peso) <= reglas.toleranciaPesoKg + MARGEN)
    if (igual === undefined) vistos.push(peso)
    return igual ?? peso
  }

  const sesiones = new Map<string, Sesion>()
  for (const s of [...series].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const reps = Math.floor(s.reps ?? 0)
    if (s.tipo === CALENTAMIENTO || reps < 1) continue
    const clave = `${s.fecha}|${s.ejercicio}`
    const sesion = sesiones.get(clave) ?? { fecha: s.fecha, ejercicio: s.ejercicio, series: [], pesoMaximo: null, mejor1RM: null }
    sesiones.set(clave, sesion)
    sesion.series.push({ peso: unificar(s.ejercicio, s.peso), reps })
  }

  return [...sesiones.values()].map((sesion) => {
    const conPeso = sesion.series.filter((s): s is { peso: number; reps: number } => s.peso !== null)
    return {
      ...sesion,
      pesoMaximo: maximo(conPeso.map((s) => s.peso)),
      mejor1RM: maximo(conPeso.map((s) => estimar1RM(s.peso, s.reps, reglas)).filter((rm) => rm !== null)),
    }
  })
}

type Mejores = { peso: number | null; rm: number | null; reps: Map<number | null, number> }

/** Compara cada sesión con todas las anteriores del mismo ejercicio. Espera las sesiones por fecha. */
export function calcularRecords(sesiones: Sesion[], reglas: Reglas = REGLAS): RecordPersonal[] {
  const mejores = new Map<string, Mejores>()
  const records: RecordPersonal[] = []

  for (const { fecha, ejercicio, series, pesoMaximo, mejor1RM } of sesiones) {
    const m = mejores.get(ejercicio) ?? { peso: null, rm: null, reps: new Map() }
    mejores.set(ejercicio, m)
    const repsHoy = new Map<number | null, number>()
    for (const s of series) repsHoy.set(s.peso, Math.max(s.reps, repsHoy.get(s.peso) ?? 0))

    // Sin un valor anterior no hay contra qué comparar: esa sesión fija la base.
    if (fecha >= reglas.inicio) {
      if (m.peso !== null && pesoMaximo !== null && pesoMaximo > m.peso + MARGEN) {
        records.push({ fecha, ejercicio, tipo: 'peso', antes: m.peso, ahora: pesoMaximo, peso: pesoMaximo })
      }
      const conMasReps = [...repsHoy].filter(([peso, reps]) => reps > (m.reps.get(peso) ?? Infinity))
      if (conMasReps.length > 0) {
        const [peso, ahora] = conMasReps.reduce((a, b) => ((b[0] ?? 0) > (a[0] ?? 0) ? b : a))
        records.push({ fecha, ejercicio, tipo: 'reps', antes: m.reps.get(peso)!, ahora, peso })
      }
      if (m.rm !== null && mejor1RM !== null && mejor1RM > m.rm + MARGEN) {
        records.push({ fecha, ejercicio, tipo: '1rm', antes: m.rm, ahora: mejor1RM, peso: null })
      }
    }

    m.peso = maximo([m.peso, pesoMaximo].filter((v) => v !== null))
    m.rm = maximo([m.rm, mejor1RM].filter((v) => v !== null))
    for (const [peso, reps] of repsHoy) m.reps.set(peso, Math.max(reps, m.reps.get(peso) ?? 0))
  }
  return records
}
