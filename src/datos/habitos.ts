import { fechaMexico, instante, lunesDe, sumarDias } from '../reglas/fechas.ts'
import { vigenciaEn } from '../reglas/habitos.ts'
import type { Clase, Fecha, Vigencia } from '../reglas/tipos.ts'
import type { Guardado, HabitoGuardado, RegistroHabito } from './tipos.ts'

const CANTIDAD_MAXIMA = 100_000
const TOTAL_MAXIMO = 1_000_000

export type Meta = { dias: number; cantidad?: number; unidad?: string }
export type DatosDeHabito = Meta & { nombre: string; clase: Clase }

const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const limpiar = (texto: string) => texto.trim().replace(/\s+/g, ' ')
/** Los cambios valen desde ese día: así no se salva una semana quitando lo que falló. */
export const proximoLunes = (hoy: Fecha) => sumarDias(lunesDe(hoy), 7)

/** Acepta 1,5 y 1.5. null si no es una cantidad mayor que 0. */
export function leerCantidad(texto: string): number | null {
  if (!/^\d+([.,]\d+)?$/.test(texto.trim())) return null
  const n = redondear(Number(texto.trim().replace(',', '.')))
  return n > 0 && n <= CANTIDAD_MAXIMA ? n : null
}

/** Qué corregir antes de guardar, o null. id: el hábito que se está editando. */
export function revisarHabito(g: Guardado, { nombre, clase, dias, cantidad, unidad }: DatosDeHabito, hoy: Fecha, id?: string): string | null {
  const limpio = limpiar(nombre)
  if (!limpio) return 'Escribe un nombre.'
  if (limpio.length > 40) return 'Usa un nombre de 40 letras o menos.'
  const igual = Object.entries(g.habitos).some(([otro, h]) =>
    otro !== id && vigenciaEn(h, proximoLunes(hoy)) && h.nombre.toLocaleLowerCase('es') === limpio.toLocaleLowerCase('es'))
  if (igual) return `Ya tienes un hábito que se llama ${limpio}.`
  if (!Number.isInteger(dias) || dias < 1 || dias > 7) return 'Elige de 1 a 7 días por semana.'
  if (clase !== 'cantidad') return null
  if (!cantidad || !(cantidad > 0 && cantidad <= CANTIDAD_MAXIMA)) return 'Escribe una cantidad mayor que 0, como 2 o 1,5.'
  return limpiar(unidad ?? '').length > 12 ? 'Usa una unidad de 12 letras o menos.' : null
}

const vigenciaCon = (desde: Fecha, clase: Clase, { dias, cantidad, unidad }: Meta): Vigencia => ({
  desde, dias, ...(clase === 'cantidad' && { cantidad: redondear(cantidad!), ...(limpiar(unidad ?? '') && { unidad: limpiar(unidad!) }) }),
})
const mismaMeta = (a: Vigencia, b: Vigencia) => a.dias === b.dias && a.cantidad === b.cantidad && a.unidad === b.unidad

const conHabito = (g: Guardado, id: string, cambio: Partial<HabitoGuardado>, ahora: Date): Guardado =>
  ({ ...g, habitos: { ...g.habitos, [id]: { ...g.habitos[id], ...cambio, cambiada: instante(ahora, g.habitos[id]?.cambiada) } } })

const existe = (g: Guardado, id: string) => Object.hasOwn(g.habitos, id)

export function crearHabito(g: Guardado, id: string, datos: DatosDeHabito, ahora: Date): Guardado {
  const hoy = fechaMexico(ahora)
  if (existe(g, id) || id.includes('/') || revisarHabito(g, datos, hoy)) return g
  return conHabito(g, id, { nombre: limpiar(datos.nombre), clase: datos.clase, vigencias: [vigenciaCon(proximoLunes(hoy), datos.clase, datos)] }, ahora)
}

/** Reemplaza lo que estaba por empezar. Regresar a lo que ya valía cancela el cambio. */
function conVigencia(g: Guardado, id: string, nueva: Vigencia, ahora: Date): Guardado {
  const { vigencias } = g.habitos[id]
  const previas = vigencias.filter((v) => v.desde < nueva.desde)
  const actual = previas.at(-1)
  const quedan = nueva.dias === 0 && !actual ? [] : actual && mismaMeta(actual, nueva) ? previas : [...previas, nueva]
  return JSON.stringify(quedan) === JSON.stringify(vigencias) ? g : conHabito(g, id, { vigencias: quedan }, ahora)
}

/** También reactiva uno quitado. */
export function cambiarMeta(g: Guardado, id: string, meta: Meta, ahora: Date): Guardado {
  const hoy = fechaMexico(ahora)
  if (!existe(g, id) || revisarHabito(g, { ...g.habitos[id], ...meta }, hoy, id)) return g
  return conVigencia(g, id, vigenciaCon(proximoLunes(hoy), g.habitos[id].clase, meta), ahora)
}

/** Lo ya anotado se conserva. Si aún no empezaba, desaparece. */
export const quitarHabito = (g: Guardado, id: string, ahora: Date): Guardado =>
  existe(g, id) ? conVigencia(g, id, { desde: proximoLunes(fechaMexico(ahora)), dias: 0 }, ahora) : g

export function renombrar(g: Guardado, id: string, nombre: string, ahora: Date): Guardado {
  if (!existe(g, id) || limpiar(nombre) === g.habitos[id].nombre) return g
  if (revisarHabito(g, { nombre, clase: 'hecho', dias: 1 }, fechaMexico(ahora), id)) return g
  return conHabito(g, id, { nombre: limpiar(nombre) }, ahora)
}

export const puedeAnotar = (g: Guardado, id: string, fecha: Fecha, hoy: Fecha) =>
  existe(g, id) && (fecha === hoy || fecha === sumarDias(hoy, -1)) && vigenciaEn(g.habitos[id], fecha) !== null

/** Hasta dónde puede bajar hoy: lo que había al terminar ese día se queda. */
export const minimoDe = (registro: RegistroHabito | undefined, hoy: Fecha) =>
  !registro ? 0 : registro.tocadoEl < hoy ? registro.total : registro.firme

/** Deja el total de ese día. Sin cantidad, 1 es que se logró y 0 que no. */
export function anotar(g: Guardado, id: string, fecha: Fecha, total: number, ahora: Date): Guardado {
  const hoy = fechaMexico(ahora)
  if (!puedeAnotar(g, id, fecha, hoy) || !Number.isFinite(total) || total > TOTAL_MAXIMO) return g
  const clave = `${id}/${fecha}`
  const previo = Object.hasOwn(g.registros, clave) ? g.registros[clave] : undefined
  const nuevo = redondear(total)
  const firme = minimoDe(previo, hoy)
  if (nuevo < firme || nuevo === (previo?.total ?? 0)) return g
  if (g.habitos[id].clase !== 'cantidad' && nuevo !== 0 && nuevo !== 1) return g
  return { ...g, registros: { ...g.registros, [clave]: { total: nuevo, firme, tocadoEl: hoy, cambiada: instante(ahora, previo?.cambiada) } } }
}
