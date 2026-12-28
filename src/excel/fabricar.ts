// Ayuda de pruebas: arma en memoria un .xlsx inventado con la forma del export de MacroFactor.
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

export function excel(filas: Fila[], { hoja = 'Workout Log', columnas = COLUMNAS } = {}): Promise<Blob> {
  const data = [columnas.map((c) => celda(c)), ...filas.map((fila) => columnas.map((c) => celda(fila[c])))]
  // El export real trae otras hojas antes de la que se lee.
  return escribir([{ data: [[celda('Date')]], sheet: 'Muscle Groups - Sets' }, { data, sheet: hoja }]).toBlob()
}
