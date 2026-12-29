import { lunesDe, sumarDias } from './fechas.ts'
import type { Fecha, Habito, HabitoEnSemana, Vigencia } from './tipos.ts'

/** La meta que valía ese día, o null si el hábito aún no empezaba o ya se había quitado. */
export function vigenciaEn({ vigencias }: Pick<Habito, 'vigencias'>, fecha: Fecha): Vigencia | null {
  const ultima = vigencias.filter((v) => v.desde <= fecha).sort((a, b) => (a.desde < b.desde ? -1 : 1)).at(-1)
  return ultima && ultima.dias > 0 ? ultima : null
}

/** Con cantidad, el día cuenta al llegar a ella. */
export function cuentaEl(habito: Habito, fecha: Fecha): boolean {
  const vigencia = vigenciaEn(habito, fecha)
  return vigencia !== null && (habito.totales[fecha] ?? 0) >= (vigencia.cantidad ?? 1)
}

/** Para lo que llega de un archivo: una meta mal escrita cambiaría semanas enteras. */
export const vigenciaValida = ({ desde, dias, cantidad, unidad }: Record<string, unknown>) =>
  typeof desde === 'string' && /^\d{4}-\d\d-\d\d$/.test(desde)
  && Number.isInteger(dias) && (dias as number) >= 0 && (dias as number) <= 7
  && (cantidad === undefined || (typeof cantidad === 'number' && cantidad > 0))
  && (unidad === undefined || typeof unidad === 'string')

const diasDe = (lunes: Fecha) => Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))

/** Los hábitos que valían esa semana y cuántos días llevan hasta hoy. */
export const habitosEnSemana = (habitos: Habito[], lunes: Fecha, hoy: Fecha): HabitoEnSemana[] => habitos.flatMap((h) => {
  const vigencia = vigenciaEn(h, lunes)
  return vigencia ? [{ id: h.id, dias: diasDe(lunes).filter((f) => f <= hoy && cuentaEl(h, f)).length, meta: vigencia.dias }] : []
})

/** Toca hoy lo que empezó el día por debajo de su meta semanal. */
export function habitosDeHoy(habitos: Habito[], hoy: Fecha): { tocan: string[]; hechos: string[] } {
  const hasta = (fecha: Fecha) => habitosEnSemana(habitos, lunesDe(hoy), fecha)
  const tocan = hasta(sumarDias(hoy, -1)).filter((h) => h.dias < h.meta).map((h) => h.id)
  return { tocan, hechos: habitos.filter((h) => tocan.includes(h.id) && cuentaEl(h, hoy)).map((h) => h.id) }
}
