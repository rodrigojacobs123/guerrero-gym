import { expect, test } from 'vitest'
import { fusionar, HISTORIAL_VACIO } from '../excel/fusionar.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import { aDatos, asignarZona, confirmarDiasPrevios, deshacer, marcar } from './acciones.ts'
import { VACIO } from './tipos.ts'

const lunes = new Date('2027-01-04T18:00:00Z')
const masTarde = new Date('2027-01-04T19:00:00Z')

test('marcar, deshacer y volver a marcar deja una sola marca vigente', () => {
  const g = marcar(deshacer(marcar(VACIO, '2027-01-04', lunes), '2027-01-04', lunes), '2027-01-04', masTarde)
  expect(aDatos(g).marcas).toEqual([{ fecha: '2027-01-04', creadaEl: '2027-01-04', origen: 'boton', actividades: ['gym'] }])
})

test('deshacer se recuerda, para que otro equipo no regrese el día', () => {
  const g = deshacer(marcar(VACIO, '2027-01-04', lunes), '2027-01-04', masTarde)
  expect(aDatos(g).marcas).toEqual([])
  expect(g.marcas['2027-01-04']).toMatchObject({ borrada: true, cambiada: '2027-01-04T19:00:00.000Z' })
})

test('no marca anteayer ni dos veces', () => {
  expect(marcar(VACIO, '2027-01-02', lunes)).toBe(VACIO)
  const g = marcar(VACIO, '2027-01-04', lunes)
  expect(marcar(g, '2027-01-04', masTarde)).toBe(g)
})

test('no deshace una marca de ayer hecha ayer', () => {
  const g = marcar(VACIO, '2027-01-04', lunes)
  expect(deshacer(g, '2027-01-04', new Date('2027-01-05T18:00:00Z'))).toBe(g)
})

test('cada cambio queda después del anterior, aunque el reloj vaya atrasado', () => {
  const g = deshacer(marcar(VACIO, '2027-01-04', masTarde), '2027-01-04', lunes)
  expect(g.marcas['2027-01-04'].borrada).toBe(true)
  expect(g.marcas['2027-01-04'].cambiada > masTarde.toISOString()).toBe(true)
})

test('los días previos se confirman una vez y solo se corrigen ese mismo día', () => {
  const g = confirmarDiasPrevios(VACIO, ['2026-12-28', '2026-12-30'], lunes)
  expect(aDatos(g).marcas.map((m) => m.origen)).toEqual(['inicial', 'inicial'])
  const corregido = confirmarDiasPrevios(g, ['2026-12-29', '2026-12-30'], masTarde)
  expect(aDatos(corregido).marcas.map((m) => m.fecha)).toEqual(['2026-12-29', '2026-12-30'])
  expect(corregido.marcas['2026-12-28'].borrada).toBe(true)
  expect(corregido.cargaInicial).toBe(g.cargaInicial)
  expect(confirmarDiasPrevios(g, ['2026-12-29'], new Date('2027-01-05T18:00:00Z'))).toBe(g)
})

test('los días previos no pisan el botón ni aceptan fechas fuera de rango', () => {
  const g = confirmarDiasPrevios(marcar(VACIO, '2027-01-04', lunes), ['2026-12-27', '2027-01-04', '2027-01-05'], masTarde)
  expect(aDatos(g).marcas).toEqual([{ fecha: '2027-01-04', creadaEl: '2027-01-04', origen: 'boton', actividades: ['gym'] }])
})

test('asignar zona guarda la elección y respeta las que solo dan récords', () => {
  const g = asignarZona(VACIO, 'Press de prueba', 'pecho', lunes)
  expect(aDatos(g).tabla).toEqual({ 'Press de prueba': { zona: 'pecho' } })
  const barra = { ...VACIO, zonas: { Barra: { zona: 'espalda' as const, soloRecords: true, cambiada: lunes.toISOString() } } }
  expect(aDatos(asignarZona(barra, 'Barra', null, masTarde)).tabla).toEqual({ Barra: { zona: null, soloRecords: true } })
})

test('aDatos entrega el historial tal cual', () => {
  const { historial } = fusionar(HISTORIAL_VACIO, { exportado: '2027-01-10T20:00:00', series: [serie('2027-01-04', 60, 8)] })
  expect(aDatos({ ...VACIO, historial }).historial).toBe(historial)
})
