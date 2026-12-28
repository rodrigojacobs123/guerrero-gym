import { expect, test } from 'vitest'
import { excel } from './fabricar.ts'
import { ErrorDeExcel, leerExcel } from './leer.ts'

test('lee fecha como texto o como fecha de Excel, y celdas vacías', async () => {
  const { series } = await leerExcel(await excel([
    { Date: '2026-12-28', Exercise: 'Press de prueba', 'Set Type': 'Standard Set', 'Weight (kg)': 60, Reps: 14.33, RIR: 1 },
    { Date: new Date('2026-12-29T00:00:00Z'), Exercise: 'Barra de prueba', 'Set Type': 'Standard Set', Reps: 8 },
    { Date: '2026-12-29', Exercise: 'Plancha de prueba', 'Set Type': 'Standard Set', Duration: 60 },
  ]), 'MacroFactor-20261229160325.xlsx')
  expect(series).toEqual([
    { fecha: '2026-12-28', ejercicio: 'Press de prueba', tipo: 'Standard Set', peso: 60, reps: 14.33, rir: 1 },
    { fecha: '2026-12-29', ejercicio: 'Barra de prueba', tipo: 'Standard Set', peso: null, reps: 8, rir: null },
    { fecha: '2026-12-29', ejercicio: 'Plancha de prueba', tipo: 'Standard Set', peso: null, reps: null, rir: null },
  ])
})

test('el orden de las columnas no importa y dos series idénticas se conservan', async () => {
  const fila = { Date: '2026-12-28', Exercise: 'Press de prueba', 'Set Type': 'Standard Set', 'Weight (kg)': 60, Reps: 10 }
  const columnas = ['Reps', 'Exercise', 'Weight (kg)', 'Date', 'Set Type']
  const { series } = await leerExcel(await excel([fila, fila], { columnas }), 'x.xlsx')
  expect(series).toHaveLength(2)
  expect(series[0]).toMatchObject({ fecha: '2026-12-28', peso: 60, reps: 10, rir: null })
})

test('la fecha del export sale del nombre o, si cambió, del último día', async () => {
  const libro = await excel(['2026-12-28', '2026-12-27'].map((Date) => ({ Date, Exercise: 'P', 'Set Type': 'Standard Set', Reps: 1 })))
  expect((await leerExcel(libro, 'MacroFactor-20261229160325 (1).xlsx')).exportado).toBe('2026-12-29T16:03:25')
  expect((await leerExcel(libro, 'mi archivo.xlsx')).exportado).toBe('2026-12-28T00:00:00')
  // Un número de 14 cifras que no es una fecha no se usa.
  expect((await leerExcel(libro, 'IMG-99999999999999.xlsx')).exportado).toBe('2026-12-28T00:00:00')
})

const problemas: [string, () => Promise<Blob>, string][] = [
  ['otro archivo', async () => new Blob(['hola']), 'Este archivo no es un Excel (.xlsx). Exporta de nuevo desde MacroFactor.'],
  ['otra hoja', () => excel([], { hoja: 'Otra' }), 'El archivo no trae la hoja "Workout Log". Revisa que sea el export de entrenamientos de MacroFactor.'],
  ['en libras', () => excel([], { columnas: ['Date', 'Exercise', 'Set Type', 'Weight (lb)', 'Reps'] }), 'Faltan columnas en "Workout Log": Weight (kg).'],
  ['vacío', () => excel([]), 'El archivo no trae ningún entrenamiento.'],
  ['fecha rara', () => excel([{ Date: 'ayer', Exercise: 'P', 'Set Type': 'Standard Set', Reps: 1 }]), 'No entiendo la fecha de la fila 2: "ayer".'],
  ['fecha imposible', () => excel([{ Date: '2026-02-31', Exercise: 'P', 'Set Type': 'Standard Set', Reps: 1 }]), 'No entiendo la fecha de la fila 2: "2026-02-31".'],
  ['peso con texto', () => excel([{ Date: '2026-12-28', Exercise: 'P', 'Set Type': 'Standard Set', 'Weight (kg)': 'mucho', Reps: 1 }]), 'No entiendo "Weight (kg)" en la fila 2: "mucho".'],
  ['sin ejercicio', () => excel([{ Date: '2026-12-28', 'Set Type': 'Standard Set', Reps: 1 }]), 'Falta el ejercicio en la fila 2.'],
]
test.each(problemas)('explica el problema: %s', async (_, crear, mensaje) => {
  const error = await leerExcel(await crear(), 'x.xlsx').catch((e: unknown) => e)
  expect(error).toBeInstanceOf(ErrorDeExcel)
  expect((error as Error).message).toBe(mensaje)
})
