import { expect, test } from 'vitest'
import { aDatos, asignarZona } from '../src/datos/acciones.ts'
import { juntar } from '../src/datos/archivos.ts'
import { unir } from '../src/datos/unir.ts'
import { archivoDeZonas } from './preparar-repo-datos.ts'

test('la tabla inicial se lee en la app y una corrección posterior no se revierte', () => {
  const tabla = { 'Press de prueba': { zona: 'pecho' as const }, Barra: { zona: 'espalda' as const, soloRecords: true } }
  const remoto = juntar(archivoDeZonas(tabla, new Date('2026-12-27T18:00:00Z')))
  expect(aDatos(remoto).tabla).toEqual(tabla)
  const corregido = asignarZona(remoto, 'Press de prueba', 'hombros', new Date('2027-01-04T18:00:00Z'))
  expect(aDatos(unir(corregido, remoto)).tabla['Press de prueba'].zona).toBe('hombros')
})
