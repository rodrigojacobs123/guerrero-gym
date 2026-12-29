import { calcularEstado } from '../reglas/estado.ts'
import { fechaMexico, instante } from '../reglas/fechas.ts'
import { cuentaEl } from '../reglas/habitos.ts'
import type { Fecha } from '../reglas/tipos.ts'
import { aDatos } from './acciones.ts'
import { juntar, repartir } from './archivos.ts'
import type { Guardado, Instante } from './tipos.ts'
import { comoTexto } from './unir.ts'

const APP = 'guerrero-gym'
const VERSION = 1

/** Un solo archivo con todo lo guardado, con la misma forma que en el repositorio. El token no está en Guardado. */
export function crearRespaldo(g: Guardado, ahora: Date): { nombre: string; texto: string } {
  return {
    nombre: `guerrero-${fechaMexico(ahora)}.json`,
    texto: JSON.stringify({ app: APP, version: VERSION, creado: ahora.toISOString(), archivos: repartir(g) }),
  }
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Revisa el archivo completo antes de aceptarlo. Si no sirve, el mensaje del error dice por qué. */
export function leerRespaldo(texto: string): { guardado: Guardado; creado: Instante } {
  const danado = new Error('Ese respaldo está dañado o incompleto. No cambié nada.')
  const masNueva = new Error('Ese respaldo es de una versión más nueva de la app. Actualízala para restaurarlo.')
  let respaldo: unknown
  try {
    respaldo = JSON.parse(texto)
  } catch {
    if (texto.startsWith(`{"app":"${APP}"`)) throw danado // se cortó al copiarlo
  }
  if (!esObjeto(respaldo) || respaldo.app !== APP) throw new Error('Ese archivo no es un respaldo de Guerrero.')
  const { version, creado, archivos } = respaldo
  if (typeof version === 'number' && version > VERSION) throw masNueva
  if (version !== VERSION || !esObjeto(archivos) || typeof creado !== 'string' || Number.isNaN(Date.parse(creado))) throw danado
  try {
    const guardado = juntar(archivos)
    calcularEstado(aDatos(guardado), new Date(creado)) // si algo por dentro está roto, falla aquí y no en la app
    return { guardado, creado }
  } catch (e) {
    throw (e as Error).message.includes('más nueva') ? masNueva : danado
  }
}

export type Comparacion = {
  /** cambia: los días en ambos lados con otra actividad. */
  marcas: { pierde: Fecha[]; agrega: Fecha[]; cambia: Fecha[] }
  entrenamientos: { pierde: Fecha[]; agrega: Fecha[]; cambia: Fecha[] }
  /** Cuántos ejercicios cambian de zona. */
  zonas: number
  /** Días logrados que se pierden o vuelven, y cuántos hábitos quedarían distintos. */
  habitos: { pierde: number; agrega: number; cambian: number }
  forma: { antes: number; ahora: number }
}

/** Qué pasaría al restaurar. No cambia nada. */
export function compararRespaldo(actual: Guardado, respaldo: Guardado, ahora: Date): Comparacion {
  const [antes, despues] = [aDatos(actual), aDatos(respaldo)]
  const faltan = (de: Fecha[], en: Fecha[]) => de.filter((f) => !en.includes(f)).sort()
  const [marcasAntes, marcasDespues] = [antes, despues].map(({ marcas }) => marcas.map((m) => m.fecha))
  const [actividadesAntes, actividadesDespues] = [antes, despues].map(({ marcas }) =>
    new Map(marcas.map(({ fecha, actividades = ['gym'] }) => [fecha, comoTexto(actividades)])))
  const [diasAntes, diasDespues] = [antes, despues].map(({ historial }) => historial.dias)
  const [logradosAntes, logradosDespues] = [antes, despues].map(({ habitos = [] }) =>
    habitos.flatMap((h) => Object.keys(h.totales).filter((f) => cuentaEl(h, f)).map((f) => `${h.id}/${f}`)))
  const [habitosAntes, habitosDespues] = [antes, despues].map(({ habitos = [] }) =>
    new Map(habitos.map(({ id, nombre, clase, vigencias }) => [id, comoTexto({ nombre, clase, vigencias })])))
  const ejercicios = new Set([...Object.keys(antes.tabla), ...Object.keys(despues.tabla)])
  return {
    marcas: {
      pierde: faltan(marcasAntes, marcasDespues),
      agrega: faltan(marcasDespues, marcasAntes),
      cambia: marcasAntes.filter((f) => marcasDespues.includes(f) && actividadesAntes.get(f) !== actividadesDespues.get(f)).sort(),
    },
    entrenamientos: {
      pierde: faltan(Object.keys(diasAntes), Object.keys(diasDespues)),
      agrega: faltan(Object.keys(diasDespues), Object.keys(diasAntes)),
      cambia: Object.keys(diasAntes).filter((f) => diasDespues[f] && comoTexto(diasAntes[f].series) !== comoTexto(diasDespues[f].series)).sort(),
    },
    zonas: [...ejercicios].filter((e) => comoTexto(antes.tabla[e]) !== comoTexto(despues.tabla[e])).length,
    habitos: {
      pierde: faltan(logradosAntes, logradosDespues).length,
      agrega: faltan(logradosDespues, logradosAntes).length,
      cambian: [...new Set([...habitosAntes.keys(), ...habitosDespues.keys()])].filter((id) => habitosAntes.get(id) !== habitosDespues.get(id)).length,
    },
    forma: { antes: calcularEstado(antes, ahora).forma, ahora: calcularEstado(despues, ahora).forma },
  }
}

/** Reemplaza todo por el respaldo. La fecha hace que también gane sobre lo más nuevo del repositorio. */
export function restaurar(actual: Guardado, respaldo: Guardado, ahora: Date): Guardado {
  const previa = [actual.restaurado, respaldo.restaurado].filter((r) => r !== undefined).sort().at(-1)
  return { ...respaldo, restaurado: instante(ahora, previa) }
}
