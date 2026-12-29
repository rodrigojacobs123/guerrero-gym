import { aDatos } from '../datos/acciones'
import type { Guardado } from '../datos/tipos'
import { debeExportar, diasSinMarcar } from '../excel/fusionar'
import { puedeMarcar } from '../reglas/asistencia'
import { REGLAS } from '../reglas/config'
import type { Estado } from '../reglas/estado'
import { sumarDias } from '../reglas/fechas'
import { enLista, fechaLarga } from './textos'

export type Aviso = { texto: string; ir?: 'habitos' | 'subir' | 'ajustes' }

/** Lo que conviene atender hoy, de lo más urgente a lo menos. */
export function calcularAvisos(estado: Estado, guardado: Guardado, recordatoriosCaidos = false): Aviso[] {
  const { marcas, historial, habitos = [] } = aDatos(guardado)
  const avisos: Aviso[] = []
  if (estado.hoy < REGLAS.inicio)
    avisos.push({ texto: `Empiezas el ${fechaLarga(REGLAS.inicio)}. Ese día se activa el botón.` })
  const pasada = estado.semanas.at(-2)
  if (pasada?.estado === 'pendiente') {
    const deHabitos = pasada.habitos.filter((h) => h.dias < h.meta).map(({ id }) => habitos.find((h) => h.id === id)!.nombre)
    const falta = [...(pasada.dias < REGLAS.metaDias ? ['ejercicio'] : []), ...deHabitos]
    avisos.push(pasada.habitos.length
      ? { texto: `Marca el domingo hoy, si lo hiciste. Falta: ${enLista.format(falta)}.`, ...(deHabitos.length > 0 && { ir: 'habitos' as const }) }
      : { texto: 'Te falta 1 día para cumplir la semana pasada. Marca el domingo hoy, si lo hiciste.' })
  }
  if (debeExportar(historial, estado.hoy))
    avisos.push({ texto: 'Sube tu Excel esta semana: MacroFactor solo exporta las últimas 4.', ir: 'subir' })

  const sinMarcar = diasSinMarcar(historial, marcas)
  if (!guardado.cargaInicial) {
    if (sinMarcar.length) avisos.push({ texto: 'Confirma los días que fuiste al gym antes de tener la app.', ir: 'subir' })
  } else {
    // Solo la semana en curso: los días más viejos ya no se pueden marcar y el aviso nunca se iría.
    const lunes = estado.semanas.at(-1)?.lunes ?? estado.hoy
    const ayer = sumarDias(estado.hoy, -1)
    const pendientes = sinMarcar.filter((f) => f >= lunes)
    const aTiempo = pendientes.filter((f) => f >= ayer && puedeMarcar(f, estado.hoy, marcas))
    const tarde = pendientes.filter((f) => !aTiempo.includes(f))
    if (tarde.length === 1)
      avisos.push({ texto: `Tu Excel trae un entrenamiento del ${fechaLarga(tarde[0])} sin marcar. Cuenta para tus récords, no para la semana.` })
    if (tarde.length > 1) // uno solo: varios avisos le quitarían su espacio al guerrero
      avisos.push({ texto: `Tu Excel trae ${tarde.length} entrenamientos sin marcar esta semana. Cuentan para tus récords, no para la semana.` })
    for (const fecha of aTiempo) avisos.push({ texto: `Tu Excel trae un entrenamiento del ${fechaLarga(fecha)}. Márcalo si fuiste al gym.` })
  }
  if (recordatoriosCaidos)
    avisos.push({ texto: 'Tus recordatorios se desactivaron. Tócame para reactivarlos en Ajustes.', ir: 'ajustes' })
  return avisos
}
