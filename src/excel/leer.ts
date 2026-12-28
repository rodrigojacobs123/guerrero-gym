import { strFromU8, unzipSync } from 'fflate'
import { InvalidInputError, InvalidSpreadsheetError, readSheet, SheetNotFoundError } from 'read-excel-file/universal'
import type { Fecha, Serie } from '../reglas/tipos.ts'

export type Carga = {
  series: Serie[]
  /** Momento del export, 'AAAA-MM-DDTHH:MM:SS'. Decide qué versión de un día es la más reciente. */
  exportado: string
}

/** Un problema del archivo, explicado para quien usa la app. */
export class ErrorDeExcel extends Error {}

const HOJA = 'Workout Log'
const OBLIGATORIAS = ['Date', 'Exercise', 'Set Type', 'Weight (kg)', 'Reps']

async function leerHoja(archivo: Blob): Promise<unknown[][]> {
  try {
    return await readSheet(archivo, HOJA)
  } catch (error) {
    if (error instanceof SheetNotFoundError) {
      throw new ErrorDeExcel(`El archivo no trae la hoja "${HOJA}". Revisa que sea el export de entrenamientos de MacroFactor.`)
    }
    if (error instanceof InvalidInputError || error instanceof InvalidSpreadsheetError) {
      throw new ErrorDeExcel('Este archivo no es un Excel (.xlsx). Exporta de nuevo desde MacroFactor.')
    }
    throw error
  }
}

/** Devuelve la fecha solo si existe en el calendario: 2026-02-31 no pasa. */
function fechaValida(texto: string): Fecha | null {
  const momento = Date.parse(`${texto}T00:00:00Z`)
  return Number.isNaN(momento) || new Date(momento).toISOString().slice(0, 10) !== texto ? null : texto
}

function leerFecha(valor: unknown, fila: number): Fecha {
  const texto = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor ?? '').trim()
  const fecha = fechaValida(texto)
  if (!fecha) throw new ErrorDeExcel(`No entiendo la fecha de la fila ${fila}: "${texto}".`)
  return fecha
}

function leerNumero(valor: unknown, columna: string, fila: number): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const numero = Number(valor)
  if (!Number.isFinite(numero)) throw new ErrorDeExcel(`No entiendo "${columna}" en la fila ${fila}: "${valor}".`)
  return numero
}

const HORA = '([01]\\d|2[0-3])'
const EN_NOMBRE = new RegExp(`MacroFactor-(\\d{4})(\\d\\d)(\\d\\d)${HORA}([0-5]\\d)([0-5]\\d)`, 'i')
const DENTRO = new RegExp(`<dcterms:created[^>]*>(\\d{4})-(\\d\\d)-(\\d\\d)T${HORA}:([0-5]\\d):([0-5]\\d)`)

function leerMomento(texto: string, patron: RegExp): string | null {
  const partes = patron.exec(texto)
  if (!partes) return null
  const [, anio, mes, dia, hora, minuto, segundo] = partes
  const fecha = fechaValida(`${anio}-${mes}-${dia}`)
  return fecha && `${fecha}T${hora}:${minuto}:${segundo}`
}

/** La hora del export está en el nombre y también dentro del archivo, por si se renombró. */
async function momentoDelExport(archivo: Blob, nombre: string, ultimoDia: Fecha): Promise<string> {
  const partes = unzipSync(new Uint8Array(await archivo.arrayBuffer()), { filter: (f) => f.name === 'docProps/core.xml' })
  const dentro = partes['docProps/core.xml']
  const momentos = [leerMomento(nombre, EN_NOMBRE), dentro ? leerMomento(strFromU8(dentro), DENTRO) : null].filter((m) => m !== null)
  // Nadie exporta antes de entrenar: si uno es anterior a los datos, se prefiere el otro.
  const momento = momentos.find((m) => m.slice(0, 10) >= ultimoDia) ?? momentos[0]
  if (!momento) {
    // Sin la hora no se sabe qué versión de un día es la buena, y se podría perder un entrenamiento.
    throw new ErrorDeExcel('No sé cuándo se exportó este archivo. Sube el original de MacroFactor, sin abrirlo ni guardarlo en otra app.')
  }
  return momento
}

/** Lee el export completo o explica por qué no se puede. Nunca devuelve una lectura a medias. */
export async function leerExcel(archivo: Blob, nombre: string): Promise<Carga> {
  const [encabezado = [], ...filas] = await leerHoja(archivo)
  const columnas = encabezado.map((titulo) => String(titulo ?? '').trim())
  const faltan = OBLIGATORIAS.filter((columna) => !columnas.includes(columna))
  if (faltan.length > 0) throw new ErrorDeExcel(`Faltan columnas en "${HOJA}": ${faltan.join(', ')}.`)

  const series: Serie[] = []
  filas.forEach((celdas, i) => {
    if (celdas.every((celda) => celda === null || celda === '')) return
    const fila = i + 2 // como la numera Excel: la 1 es el encabezado
    const valor = (columna: string) => celdas[columnas.indexOf(columna)]
    const fecha = leerFecha(valor('Date'), fila)
    const ejercicio = String(valor('Exercise') ?? '').trim()
    if (!ejercicio) throw new ErrorDeExcel(`Falta el ejercicio en la fila ${fila}.`)
    series.push({
      fecha,
      ejercicio,
      tipo: String(valor('Set Type') ?? '').trim(),
      peso: leerNumero(valor('Weight (kg)'), 'Weight (kg)', fila),
      reps: leerNumero(valor('Reps'), 'Reps', fila),
      rir: leerNumero(valor('RIR'), 'RIR', fila),
    })
  })
  if (series.length === 0) throw new ErrorDeExcel('El archivo no trae ningún entrenamiento.')

  const ultimoDia = series.reduce((ultimo, s) => (s.fecha > ultimo ? s.fecha : ultimo), '')
  return { series, exportado: await momentoDelExport(archivo, nombre, ultimoDia) }
}
