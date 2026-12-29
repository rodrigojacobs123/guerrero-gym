import type { Historial } from '../excel/fusionar.ts'
import { VACIO, type Guardado } from './tipos.ts'

const MARCAS = 'datos/marcas.json'
const ZONAS = 'datos/zonas.json'
/** Lleva la fecha de restauración: se sube al final, cuando los demás ya están completos. */
export const EXPORTS = 'datos/exports.json'
const MES = /^datos\/entrenamientos\/\d{4}-\d{2}\.json$/

export const esArchivoDeDatos = (ruta: string) => [MARCAS, ZONAS, EXPORTS].includes(ruta) || MES.test(ruta)
/** Cómo queda en el repo un archivo que ya no tiene datos: la app nunca borra archivos. */
export const sinDatos = (ruta: string) => ({ version: 1, [ruta === MARCAS ? 'marcas' : ruta === ZONAS ? 'zonas' : 'dias']: {} })

const vacio = (v: object) => Object.keys(v).length === 0

/** Reparte los datos en archivos chicos: GitHub lee normalmente hasta 1 MB por archivo. */
export function repartir({ marcas, zonas, historial, cargaInicial, restaurado }: Guardado): Record<string, unknown> {
  const { dias, exports, decisiones } = historial
  const archivos: Record<string, unknown> = {}
  if (!vacio(marcas)) archivos[MARCAS] = { version: 1, marcas }
  if (!vacio(zonas)) archivos[ZONAS] = { version: 1, zonas }
  if (exports.length || !vacio(decisiones) || cargaInicial || restaurado)
    archivos[EXPORTS] = { version: 1, exports, decisiones, cargaInicial, ...(restaurado && { restaurado }) }
  const meses = new Map<string, Historial['dias']>()
  for (const [fecha, dia] of Object.entries(dias)) {
    const mes = fecha.slice(0, 7)
    meses.set(mes, { ...meses.get(mes), [fecha]: dia })
  }
  for (const [mes, delMes] of meses) archivos[`datos/entrenamientos/${mes}.json`] = { version: 1, dias: delMes }
  return archivos
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const danado = (ruta: string) => new Error(`El archivo ${ruta} está dañado. No cambié nada.`)

const valida = (v: unknown) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) && !Number.isNaN(Date.parse(v))

/** Al unir gana el cambio más reciente: un registro sin fecha válida ganaría o perdería siempre. */
function conFecha(ruta: string, registros: Record<string, any>) {
  if (!Object.values(registros).every((r) => esObjeto(r) && valida(r.cambiada))) throw danado(ruta)
  return registros
}

function abrir(ruta: string, contenido: unknown, ...partes: string[]): Record<string, any> {
  if (esObjeto(contenido) && typeof contenido.version === 'number' && contenido.version > 1)
    throw new Error('Tus datos vienen de una versión más nueva de la app. Actualízala para sincronizar.')
  if (!esObjeto(contenido) || contenido.version !== 1 || !partes.every((p) => esObjeto(contenido[p])))
    throw danado(ruta)
  return contenido
}

export function juntar(archivos: Record<string, unknown>): Guardado {
  const g: Guardado = { ...VACIO, historial: { ...VACIO.historial, dias: {} } }
  for (const [ruta, contenido] of Object.entries(archivos)) {
    if (ruta === MARCAS) g.marcas = conFecha(ruta, abrir(ruta, contenido, 'marcas').marcas)
    else if (ruta === ZONAS) g.zonas = conFecha(ruta, abrir(ruta, contenido, 'zonas').zonas)
    else if (ruta === EXPORTS) {
      const { exports, decisiones, cargaInicial, restaurado } = abrir(ruta, contenido, 'decisiones')
      if (!Array.isArray(exports) || (restaurado !== undefined && !valida(restaurado))) throw danado(ruta)
      g.historial = { ...g.historial, exports, decisiones: conFecha(ruta, decisiones) }
      g.cargaInicial = cargaInicial ?? null
      if (restaurado) g.restaurado = restaurado
    } else if (MES.test(ruta)) Object.assign(g.historial.dias, abrir(ruta, contenido, 'dias').dias)
  }
  return g
}
