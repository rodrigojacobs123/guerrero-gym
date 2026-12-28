import { REGLAS, type Reglas } from './config.ts'
import type { Fecha } from './tipos.ts'

const DIA = 86_400_000
const aUTC = (fecha: Fecha) => Date.parse(`${fecha}T00:00:00Z`)

/** El día que es en México, sin importar la zona horaria del teléfono. */
export function fechaMexico(ahora: Date, reglas: Reglas = REGLAS): Fecha {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: reglas.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ahora)
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)!.value
  return `${parte('year')}-${parte('month')}-${parte('day')}`
}

export function sumarDias(fecha: Fecha, dias: number): Fecha {
  return new Date(aUTC(fecha) + dias * DIA).toISOString().slice(0, 10)
}

export function diasEntre(desde: Fecha, hasta: Fecha): number {
  return (aUTC(hasta) - aUTC(desde)) / DIA
}

export function lunesDe(fecha: Fecha): Fecha {
  const diaDeLaSemana = new Date(aUTC(fecha)).getUTCDay() // 0 es domingo
  return sumarDias(fecha, -((diaDeLaSemana + 6) % 7))
}

/** Momento de un cambio, en UTC. Siempre posterior al anterior, aunque el reloj del teléfono vaya atrasado. */
export function instante(ahora: Date, anterior?: string): string {
  return new Date(Math.max(ahora.getTime(), anterior ? Date.parse(anterior) + 1 : 0)).toISOString()
}
