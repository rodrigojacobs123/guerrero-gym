import type { Instante } from '../datos/tipos.ts'
import type { Fecha } from '../reglas/tipos.ts'

// Lo que comparten la app y la tarea de GitHub, dentro del repo privado.
export const CARPETA = 'avisos'
export const SUSCRIPCION = `${CARPETA}/suscripcion.json`
export const ULTIMO = `${CARPETA}/ultimo.json`

/** La dirección que Apple le dio a este teléfono y las llaves para cifrarle mensajes. */
export type Suscripcion = { endpoint: string; keys: { p256dh: string; auth: string } }
/** suscripcion es null cuando se desactivan. */
export type ArchivoSuscripcion = { version: 1; suscripcion: Suscripcion | null; cambiada: Instante }
export type UltimoAviso = { version: 1; fecha: Fecha; momento: Instante; resultado: 'enviado' | 'sin aviso' | 'vencida' | 'fallo' }

/** Apple dejó de aceptarla y no se ha activado otra desde entonces. */
export const vencio = (archivo: ArchivoSuscripcion, ultimo: UltimoAviso | null) =>
  ultimo?.resultado === 'vencida' && archivo.cambiada < ultimo.momento
