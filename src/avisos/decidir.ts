import { evaluarSemanas } from '../reglas/asistencia.ts'
import { REGLAS, type Reglas } from '../reglas/config.ts'
import { fechaMexico, lunesDe, sumarDias } from '../reglas/fechas.ts'
import type { Marca } from '../reglas/tipos.ts'

/** ir: la pantalla que abre al tocar el aviso. */
export type AvisoDiario = { titulo: string; cuerpo: string; ir: 'inicio' | 'subir' }

/** El único recordatorio de hoy, o null. Se envía aunque ya no alcancen los días para la meta. */
export function queAvisar(marcas: Marca[], ahora: Date, reglas: Reglas = REGLAS): AvisoDiario | null {
  const hoy = fechaMexico(ahora, reglas)
  if (hoy < reglas.inicio) return null
  const semanas = evaluarSemanas(marcas, hoy, reglas)
  const { dias } = semanas.at(-1)!
  const tocaGym = dias < reglas.metaDias && !marcas.some((m) => m.fecha === hoy)
  const cuenta = `Llevas ${dias} de ${reglas.metaDias} esta semana.`

  if (hoy === sumarDias(lunesDe(hoy), 6)) {
    const cuerpo = !tocaGym ? 'Expórtalo de MacroFactor y cárgalo en la app.'
      : dias === reglas.metaDias - 1 ? `Y hoy puedes cumplir tu semana: llevas ${dias} de ${reglas.metaDias}.`
      : cuenta
    return { titulo: 'Sube tu Excel', cuerpo, ir: 'subir' }
  }
  if (!tocaGym) return null
  const pendiente = semanas.at(-2)?.estado === 'pendiente'
  return {
    titulo: 'Hoy toca gym',
    cuerpo: pendiente ? 'Si ayer fuiste, márcalo hoy: te falta 1 día para cumplir la semana pasada.' : cuenta,
    ir: 'inicio',
  }
}
