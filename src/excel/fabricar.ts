// Ayuda de pruebas: arma en memoria un .xlsx inventado con la forma del export de MacroFactor.
import { strToU8, unzipSync, zipSync } from 'fflate'
import escribir from 'write-excel-file/universal'

export const COLUMNAS = [
  'Date', 'Workout Duration', 'Workout', 'Exercise', 'Exercise Base Weight (kg)', 'Set Type',
  'Weight (kg)', 'Reps', 'RIR', 'Duration', 'Distance short (m)', 'Distance long (km)',
]
type Valor = string | number | Date | undefined
export type Fila = Record<string, Valor>

const celda = (valor: Valor) => {
  if (valor === undefined) return null
  return valor instanceof Date ? { value: valor, type: Date, format: 'yyyy-mm-dd' } : { value: valor }
}

type Opciones = { hoja?: string; columnas?: string[]; creado?: string | null }

/** creado es la hora que MacroFactor guarda dentro del archivo; null imita un archivo que la perdió. */
export async function excel(
  filas: Fila[], { hoja = 'Workout Log', columnas = COLUMNAS, creado = '2026-12-30T10:00:00.514898' }: Opciones = {},
): Promise<Blob> {
  const data = [columnas.map((c) => celda(c)), ...filas.map((fila) => columnas.map((c) => celda(fila[c])))]
  // El export real trae otras hojas antes de la que se lee.
  const libro = await escribir([{ data: [[celda('Date')]], sheet: 'Muscle Groups - Sets' }, { data, sheet: hoja }]).toBlob()
  if (creado === null) return libro
  const partes = unzipSync(new Uint8Array(await libro.arrayBuffer()))
  partes['docProps/core.xml'] = strToU8(
    `<cp:coreProperties><dcterms:created xsi:type="dcterms:W3CDTF">${creado}</dcterms:created></cp:coreProperties>`,
  )
  return new Blob([zipSync(partes) as Uint8Array<ArrayBuffer>])
}
