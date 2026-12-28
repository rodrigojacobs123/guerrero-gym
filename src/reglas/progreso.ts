import { REGLAS, type Reglas } from './config.ts'
import type { Semana } from './tipos.ts'

export type Progreso = {
  puntos: number
  /** De 1 a 6. Una forma alcanzada nunca se pierde. */
  forma: number
  siguienteUmbral: number | null
  racha: number
  mejorRacha: number
  /** Niveles de músculo que hoy se restan a todas las zonas. */
  deuda: number
  /** La primera vez que se llegó a cada forma, para la cinemática. */
  formasAlcanzadas: { forma: number; semana: number }[]
}

/** Recorre las semanas cerradas en orden. Las pendientes y la que está en curso no mueven nada. */
export function calcularProgreso(semanas: Semana[], reglas: Reglas = REGLAS): Progreso {
  const umbrales = reglas.umbralesForma
  const p: Progreso = { puntos: 0, forma: 1, siguienteUmbral: null, racha: 0, mejorRacha: 0, deuda: 0, formasAlcanzadas: [] }
  for (const { estado, numero } of semanas) {
    if (estado === 'cumplida') {
      p.puntos += 1
      p.racha += 1
      p.mejorRacha = Math.max(p.mejorRacha, p.racha)
      p.deuda = Math.max(0, p.deuda - 1)
      if (p.forma < umbrales.length && p.puntos >= umbrales[p.forma]) {
        p.forma += 1
        p.formasAlcanzadas.push({ forma: p.forma, semana: numero })
      }
    } else if (estado === 'incumplida') {
      p.puntos = Math.max(umbrales[p.forma - 1], p.puntos - 1)
      p.racha = 0
      p.deuda = Math.min(reglas.deudaMaxima, p.deuda + 1)
    }
  }
  p.siguienteUmbral = umbrales[p.forma] ?? null
  return p
}

/** De 0 a 1, dentro de la forma actual. */
export function intensidadAura(diasSemana: number, racha: number, reglas: Reglas = REGLAS): number {
  const { base, porDias, porRacha, rachaMaxima } = reglas.aura
  return base
    + porDias * (Math.min(diasSemana, reglas.metaDias) / reglas.metaDias)
    + porRacha * (Math.min(racha, rachaMaxima) / rachaMaxima)
}
