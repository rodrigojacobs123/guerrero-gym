import { REGLAS, type Reglas } from './config.ts'
import { lunesDe, sumarDias } from './fechas.ts'
import type { Fecha, Marca, Semana } from './tipos.ts'

/** Hoy o ayer, una vez por día y nunca antes del inicio. */
export function puedeMarcar(fecha: Fecha, hoy: Fecha, marcas: Marca[], reglas: Reglas = REGLAS): boolean {
  const esHoyOAyer = fecha === hoy || fecha === sumarDias(hoy, -1)
  return esHoyOAyer && fecha >= reglas.inicio && !marcas.some((m) => m.fecha === fecha)
}

/** La marca de hoy, o la de ayer si se hizo hoy por error. */
export function puedeDeshacer(fecha: Fecha, hoy: Fecha, marcas: Marca[]): boolean {
  const marca = marcas.find((m) => m.fecha === fecha)
  if (!marca) return false
  return fecha === hoy || (fecha === sumarDias(hoy, -1) && marca.creadaEl === hoy)
}

/** Todas las semanas desde el inicio hasta la que está en curso. */
export function evaluarSemanas(marcas: Marca[], hoy: Fecha, reglas: Reglas = REGLAS): Semana[] {
  const marcados = new Set(marcas.map((m) => m.fecha))
  const semanas: Semana[] = []
  for (let lunes = lunesDe(reglas.inicio); lunes <= hoy; lunes = sumarDias(lunes, 7)) {
    const fechas = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
    const dias = fechas.filter((f) => f >= reglas.inicio && f <= hoy && marcados.has(f)).length
    const domingo = fechas[6]
    const domingoAunCuenta = hoy === sumarDias(domingo, 1) && !marcados.has(domingo)
    let estado: Semana['estado'] = 'incumplida'
    if (hoy <= domingo) estado = 'en curso'
    else if (dias >= reglas.metaDias) estado = 'cumplida'
    else if (dias === reglas.metaDias - 1 && domingoAunCuenta) estado = 'pendiente'
    semanas.push({ numero: semanas.length + 1, lunes, dias, estado })
  }
  return semanas
}
