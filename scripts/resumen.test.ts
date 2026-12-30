import { expect, test } from 'vitest'
import { fusionar, HISTORIAL_VACIO } from '../src/excel/fusionar.ts'
import { serie } from '../src/reglas/ayudas-pruebas.ts'
import { calcularEstado } from '../src/reglas/estado.ts'
import { aCSV, armarResumen } from './resumen.ts'

const { historial } = fusionar(HISTORIAL_VACIO, {
  exportado: '2027-01-07T20:00:00',
  series: [serie('2027-01-04', 60, 10), serie('2027-01-06', 30, 8, { tipo: 'Warm-Up Set' }), serie('2027-01-06', 65, 10)],
})
const estado = calcularEstado(
  { marcas: [], historial, tabla: { 'Press de prueba': { zona: 'pecho' } } }, new Date('2027-01-07T18:00:00Z'),
)

test('el resumen trae las 8 zonas y los récords con antes y después', () => {
  const texto = armarResumen(estado, historial)
  for (const zona of ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Antebrazo', 'Trapecio', 'Piernas']) expect(texto).toContain(zona)
  expect(texto).toContain('2 días de entrenamiento, 2 series que cuentan y 1 de calentamiento')
  expect(texto).toMatch(/2027-01-06\s+Press de prueba\s+más peso\s+60 kg -> 65 kg/)
  expect(texto).not.toContain('ENSAYO')
})

test('el ensayo se anuncia en la primera línea', () => {
  expect(armarResumen(estado, historial, true).split('\n')[0]).toBe('ENSAYO: no son tus datos oficiales.')
})

test('el CSV protege comas y comillas', () => {
  expect(aCSV([{ a: 'uno, "dos"', b: null }, { a: 'x', b: 1.5 }])).toBe('a,b\n"uno, ""dos""",\nx,1.5\n')
})
