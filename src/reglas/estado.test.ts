import { expect, test } from 'vitest'
import { fusionar, HISTORIAL_VACIO, type Historial } from '../excel/fusionar.ts'
import { serie } from './ayudas-pruebas.ts'
import { REGLAS } from './config.ts'
import { calcularEstado, compararEstados } from './estado.ts'
import { sumarDias } from './fechas.ts'
import type { Actividad, Marca, Serie, TablaZonas } from './tipos.ts'

const tabla: TablaZonas = { A: { zona: 'pecho' }, Pierna: { zona: null } }
const lunes = (semana: number) => sumarDias(REGLAS.inicio, (semana - 1) * 7)
const mediodia = (fecha: string) => new Date(`${fecha}T18:00:00Z`) // 12:00 en México
/** El lunes en que ya cerró la semana n (sin semanas de 4 días, no hay pendientes). */
const lunesTras = (n: number) => mediodia(lunes(n + 1))

/** C: 5 días marcados. I: solo 2. */
const anio = (patron: string): Marca[] => [...patron].flatMap((letra, i) =>
  Array.from({ length: letra === 'C' ? 5 : 2 }, (_, dia) => {
    const fecha = sumarDias(lunes(i + 1), dia)
    return { fecha, creadaEl: fecha, origen: 'boton' as const }
  }))
const historial = (...series: Serie[]): Historial => fusionar(HISTORIAL_VACIO, { series, exportado: '2027-01-01T00:00:00' }).historial
/** Una sesión por semana, de una sola rep: el 1RM es el peso. */
const progresion = (rms: number[]) => historial(...rms.map((rm, i) => serie(lunes(i + 1), rm, 1, { ejercicio: 'A' })))

test('antes del inicio todo está en cero aunque haya historial', () => {
  const previo = historial(serie('2026-01-12', 60, 10, { ejercicio: 'A' }), serie('2026-01-20', 80, 10, { ejercicio: 'A' }))
  const e = calcularEstado({ marcas: [], historial: previo, tabla }, mediodia('2026-12-27'))
  expect(e).toMatchObject({ hoy: '2026-12-27', puntos: 0, forma: 1, racha: 0, deuda: 0, records: [], semanas: [], diasEstaSemana: 0, aura: 0.2 })
})

test('nivel ganado 3, dos semanas incumplidas y una cumplida: se ve 2', () => {
  const e = calcularEstado({ marcas: anio('CCCCIIC'), historial: progresion([100, 100, 100, 112]), tabla }, lunesTras(7))
  expect(e.zonas.pecho).toMatchObject({ nivelGanado: 3, nivelVisible: 2 })
})

test('la deuda nunca deja un nivel negativo', () => {
  const e = calcularEstado({ marcas: anio('IIII'), historial: HISTORIAL_VACIO, tabla }, lunesTras(4))
  expect(e.zonas.pecho.nivelVisible).toBe(0)
})

test('un año con 5 semanas fallidas llega a la forma 6', () => {
  const patron = ('CCCCCCCCC' + 'I').repeat(5) + 'CC'
  expect(calcularEstado({ marcas: anio(patron), historial: HISTORIAL_VACIO, tabla }, lunesTras(52))).toMatchObject({ puntos: 42, forma: 6 })
})

test('el aura usa los días de la semana en curso y la racha', () => {
  const e = calcularEstado({ marcas: anio('CCC'), historial: HISTORIAL_VACIO, tabla }, mediodia(sumarDias(lunes(3), 1)))
  expect(e).toMatchObject({ diasEstaSemana: 2, racha: 2 })
  expect(e.aura).toBeCloseTo(0.2 + 0.25 * (2 / 5) + 0.55 * (2 / 8), 10)
})

test('un lunes pendiente conserva la racha y empieza la semana en 0', () => {
  const marcas = anio('CC').filter((m) => m.fecha !== sumarDias(lunes(2), 4))
  const e = calcularEstado({ marcas, historial: HISTORIAL_VACIO, tabla }, lunesTras(2))
  expect(e.semanas.map((s) => s.estado)).toEqual(['cumplida', 'pendiente', 'en curso'])
  expect(e).toMatchObject({ racha: 1, diasEstaSemana: 0, deuda: 0 })
})

test('compararEstados dice qué cambió, y nada si se repite la carga', () => {
  const marcas = anio('CCCC')
  const antes = calcularEstado({ marcas, historial: progresion([100, 100, 100]), tabla }, lunesTras(4))
  const ahora = calcularEstado({ marcas, historial: progresion([100, 100, 100, 112]), tabla }, lunesTras(4))
  expect(compararEstados(antes, ahora).zonas).toEqual([{ zona: 'pecho', antes: 0, ahora: 3 }])
  expect(compararEstados(antes, ahora).records.map((r) => r.tipo)).toEqual(['peso', '1rm'])
  expect(compararEstados(ahora, ahora)).toEqual({ records: [], zonas: [], forma: null })
})

test('cargar un export más viejo no anuncia como nuevos récords que ya existían', () => {
  const ya = [serie(lunes(1), 40, 5), serie(lunes(2), 49.896, 5), serie(lunes(3), 49.896, 6)].map((s) => ({ ...s, ejercicio: 'A' }))
  const conViejo = [serie(sumarDias(lunes(1), 1), 49.895, 1, { ejercicio: 'A' }), ...ya]
  const estadoCon = (series: Serie[]) => calcularEstado({ marcas: [], historial: historial(...series), tabla }, lunesTras(4))
  const claves = compararEstados(estadoCon(ya), estadoCon(conViejo)).records.map((r) => [r.fecha, r.tipo])
  expect(claves).not.toContainEqual([lunes(2), '1rm'])
  expect(claves).not.toContainEqual([lunes(3), '1rm'])
})

test('compararEstados avisa si subió de forma', () => {
  const con = (patron: string) => calcularEstado({ marcas: anio(patron), historial: HISTORIAL_VACIO, tabla }, lunesTras(4))
  expect(compararEstados(con('CCCI'), con('CCCC')).forma).toEqual({ antes: 1, ahora: 2 })
})

test('un ejercicio desconocido se reporta; uno de pierna con zona null no', () => {
  const conNuevo = historial(serie('2026-12-29', 10, 5, { ejercicio: 'Nuevo' }), serie('2026-12-29', 90, 5, { ejercicio: 'Pierna' }))
  expect(calcularEstado({ marcas: [], historial: conNuevo, tabla }, lunesTras(1)).ejerciciosSinZona).toEqual(['Nuevo'])
})

const conActividad = (marcas: Marca[], actividades: Actividad[]) => marcas.map((m) => ({ ...m, actividades }))
const piernasCon = (marcas: Marca[], semanas: number) =>
  calcularEstado({ marcas, historial: HISTORIAL_VACIO, tabla }, lunesTras(semanas)).zonas.piernas

test('la deuda por semanas incumplidas también baja las piernas', () => {
  expect(piernasCon(conActividad(anio('CCCC'), ['cardio']), 4)).toMatchObject({ nivelGanado: 2, nivelVisible: 2 })
  expect(piernasCon(conActividad(anio('CCCCI'), ['cardio']), 5)).toMatchObject({ nivelGanado: 2, nivelVisible: 1 })
})

test('corregir cardio a gym resta el día', () => {
  const marcas = conActividad(anio('CC'), ['cardio']).slice(0, 8)
  const corregidas = marcas.map((m, i) => i === 7 ? { ...m, actividades: ['gym' as const] } : m)
  expect(piernasCon(marcas, 2)).toMatchObject({ nivelGanado: 1, diasActivos: 8 })
  expect(piernasCon(corregidas, 2)).toMatchObject({ nivelGanado: 0, diasActivos: 7 })
})
