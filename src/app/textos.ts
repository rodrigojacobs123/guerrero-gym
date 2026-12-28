import type { Fecha, Zona } from '../reglas/tipos'

/** Nombres provisionales: cada uno se aprueba con su forma en la fase 3. */
export const FORMAS = ['Despertar', 'Chispa', 'Corriente', 'Forja', 'Tormenta', 'Soberano']

export const NOMBRE_ZONA: Record<Zona, string> = {
  pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps',
  triceps: 'Tríceps', antebrazo: 'Antebrazo', trapecio: 'Trapecio',
}

const con = (opciones: Intl.DateTimeFormatOptions) => {
  const formato = new Intl.DateTimeFormat('es-MX', { ...opciones, timeZone: 'UTC' })
  return (fecha: Fecha) => formato.format(new Date(`${fecha}T00:00:00Z`)).replace(',', '')
}
/** lunes */
export const diaSemana = con({ weekday: 'long' })
/** 4 de enero */
export const diaYMes = con({ day: 'numeric', month: 'long' })
/** enero de 2027 */
export const mesYAnio = con({ month: 'long', year: 'numeric' })
/** lunes 4 de enero */
export const fechaLarga = (fecha: Fecha) => `${diaSemana(fecha)} ${diaYMes(fecha)}`

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
