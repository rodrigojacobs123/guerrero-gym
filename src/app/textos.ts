import type { Actividad, Fecha, RecordPersonal, Vigencia, Zona } from '../reglas/tipos'

export const FORMAS = ['Despertar', 'Chispa', 'Corriente', 'Forja', 'Tormenta', 'Soberano']

export const NOMBRE_ZONA: Record<Zona, string> = {
  pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps',
  triceps: 'Tríceps', antebrazo: 'Antebrazo', trapecio: 'Trapecio', piernas: 'Piernas',
}

export const NOMBRE_ACTIVIDAD: Record<Actividad, string> = { gym: 'Gym', cardio: 'Cardio', deporte: 'Otro deporte' }
export const enLista = new Intl.ListFormat('es-MX', { type: 'conjunction' })
/** gym y cardio */
export const nombrarActividades = (actividades: Actividad[]) => enLista.format(actividades.map((a) => NOMBRE_ACTIVIDAD[a].toLowerCase()))

const con = (opciones: Intl.DateTimeFormatOptions) => {
  const formato = new Intl.DateTimeFormat('es-MX', { ...opciones, timeZone: 'UTC' })
  return (fecha: Fecha) => formato.format(new Date(`${fecha}T00:00:00Z`)).replace(',', '')
}
/** lunes */
export const diaSemana = con({ weekday: 'long' })
/** 4 de enero */
export const diaYMes = con({ day: 'numeric', month: 'long' })
/** 4 ene */
export const diaCorto = con({ day: 'numeric', month: 'short' })
/** enero de 2027 */
export const mesYAnio = con({ month: 'long', year: 'numeric' })
/** lunes 4 de enero */
export const fechaLarga = (fecha: Fecha) => `${diaSemana(fecha)} ${diaYMes(fecha)}`

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })
const conCentesimas = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 })
/** 1.5 L */
export const conUnidad = (n: number, unidad?: string) => `${conCentesimas.format(n)}${unidad ? ` ${unidad}` : ''}`
/** 7 días por semana, 1.5 L al día */
export const describirMeta = ({ dias, cantidad, unidad }: Vigencia) =>
  `${plural(dias, 'día', 'días')} por semana${cantidad === undefined ? '' : `, ${conUnidad(cantidad, unidad)} al día`}`
export const kg = (n: number) => `${numero.format(n)} kg`
export const porcentaje = (fraccion: number) => `${numero.format(fraccion * 100)} %`

export function describirRecord({ tipo, antes, ahora, peso }: RecordPersonal): string {
  if (tipo === 'reps') return `Más reps: de ${antes} a ${ahora}${peso === null ? '' : ` con ${kg(peso)}`}`
  return `${tipo === 'peso' ? 'Más peso' : '1RM estimado'}: de ${numero.format(antes)} a ${kg(ahora)}`
}
