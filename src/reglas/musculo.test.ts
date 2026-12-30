import { expect, test } from 'vitest'
import { serie } from './ayudas-pruebas.ts'
import { sumarDias } from './fechas.ts'
import { calcularMusculo } from './musculo.ts'
import { agruparSesiones } from './records.ts'
import { ZONAS, type Actividad, type Fecha, type Marca, type Sesion, type TablaZonas } from './tipos.ts'

const tabla: TablaZonas = {
  A: { zona: 'pecho' }, B: { zona: 'pecho' }, C: { zona: 'pecho' }, D: { zona: 'pecho' },
  Barra: { zona: 'espalda', soloRecords: true }, Abdomen: { zona: null }, Sentadilla: { zona: 'piernas' },
}
// Una sola rep: el 1RM es el peso.
const sesion = (ejercicio: string, fecha: Fecha, rm: number): Sesion => agruparSesiones([serie(fecha, rm, 1, { ejercicio })])[0]
const sesiones = (ejercicio: string, rms: number[], desde = '2027-01-04') => rms.map((rm, i) => sesion(ejercicio, sumarDias(desde, i * 2), rm))
const pecho = (...listas: Sesion[][]) => calcularMusculo(listas.flat().sort((a, b) => a.fecha.localeCompare(b.fecha)), tabla).pecho

test('necesita 3 sesiones y la base es la mejor de ellas', () => {
  expect(pecho(sesiones('A', [100, 130]))).toMatchObject({ nivelGanado: 0, mejora: null })
  expect(pecho(sesiones('A', [90, 100, 95]))).toMatchObject({ nivelGanado: 0, mejora: 0 })
})

test.each([[102.9, 0], [103, 1], [107, 2], [112, 3], [118, 4], [125, 5], [160, 5]])('de 100 a %f: nivel %i', (mejor, nivel) => {
  expect(pecho(sesiones('A', [100, 100, 100, mejor])).nivelGanado).toBe(nivel)
})

test('promedia los 3 ejercicios que más mejoran', () => {
  const r = pecho(...([['A', 130], ['B', 112], ['C', 103], ['D', 100]] as const).map(([e, m]) => sesiones(e, [100, 100, 100, m])))
  expect(r.mejora).toBeCloseTo(0.15, 10)
  expect(r.nivelGanado).toBe(3)
})

test('no baja por entrenar peor ni por un ejercicio nuevo', () => {
  expect(pecho(sesiones('A', [100, 100, 100, 112, 80])).nivelGanado).toBe(3)
  expect(pecho(sesiones('A', [100, 100, 100, 112]), sesiones('B', [50, 50, 50, 50], '2027-02-01')).nivelGanado).toBe(3)
})

test('todo lo anterior al inicio entra en la base', () => {
  const antes = [['2026-01-12', 100], ['2026-01-14', 100], ['2026-01-16', 100], ['2026-01-19', 120]] as const
  expect(pecho([...antes.map(([f, rm]) => sesion('A', f, rm)), sesion('A', '2027-01-04', 120)]).mejora).toBe(0)
})

test('solo récords no suma a la zona; reps altas se avisan', () => {
  expect(calcularMusculo(sesiones('Barra', [50, 50, 50, 90]), tabla).espalda.mejora).toBeNull()
  expect(pecho(agruparSesiones([serie('2027-01-04', 20, 18, { ejercicio: 'A' })])).repsAltas).toBe(true)
  expect(pecho(sesiones('A', [100])).repsAltas).toBe(false)
  // También si la zona ya tenía nivel: sin este aviso se quedaría detenida sin explicación.
  const yaConNivel = [...sesiones('A', [100, 100, 100, 112]), ...agruparSesiones([serie('2027-02-01', 20, 18, { ejercicio: 'A' })])]
  expect(pecho(yaConNivel)).toMatchObject({ nivelGanado: 3, repsAltas: true })
})

test('muestra cuántas sesiones lleva cada ejercicio', () => {
  expect(pecho(sesiones('A', [100, 100, 100, 112]), sesiones('B', [50])).ejercicios).toEqual([
    { ejercicio: 'A', sesiones: 4, mejora: expect.closeTo(0.12, 10) }, { ejercicio: 'B', sesiones: 1, mejora: null },
  ])
})

const marca = (fecha: Fecha, actividades?: Actividad[]): Marca => ({ fecha, creadaEl: fecha, origen: 'boton', actividades })
const conCardio = (dias: number, desde = '2026-12-28') => Array.from({ length: dias }, (_, i) => marca(sumarDias(desde, i), ['cardio']))
const piernas = (marcas: Marca[], lista: Sesion[] = []) => calcularMusculo(lista, tabla, marcas).piernas

test.each([[0, 0], [7, 0], [8, 1], [19, 1], [20, 2], [40, 3], [65, 4], [94, 4], [95, 5], [200, 5]])(
  '%i días de cardio dan el nivel %i de piernas', (dias, nivel) => {
    expect(piernas(conCardio(dias))).toMatchObject({ nivelGanado: nivel, diasActivos: dias, mejora: null })
  })

test('gym y cardio el mismo día es un día; solo gym no cuenta; otro deporte sí', () => {
  expect(piernas([marca('2027-01-04', ['gym', 'cardio', 'deporte'])]).diasActivos).toBe(1)
  expect(piernas([marca('2027-01-04', ['gym'])]).diasActivos).toBe(0)
  expect(piernas([marca('2027-01-04', ['deporte'])]).diasActivos).toBe(1)
})

test('una marca sin actividad guardada es de gym y no cuenta para piernas', () => {
  expect(piernas([marca('2026-12-28')]).diasActivos).toBe(0)
})

test('el cardio cuenta desde el 28 de diciembre, no antes', () => {
  expect(piernas(conCardio(3, '2026-12-26')).diasActivos).toBe(1)
})

test('las piernas toman el nivel mayor entre cardio y pesas', () => {
  expect(piernas(conCardio(20), sesiones('Sentadilla', [100, 100, 100, 103])).nivelGanado).toBe(2)
  expect(piernas(conCardio(3), sesiones('Sentadilla', [100, 100, 100, 112]))).toMatchObject({ nivelGanado: 3, diasActivos: 3 })
})

test('el cardio no cambia ninguna otra zona', () => {
  const lista = sesiones('A', [100, 100, 100, 112])
  const [sin, con] = [calcularMusculo(lista, tabla), calcularMusculo(lista, tabla, conCardio(95))]
  for (const zona of ZONAS.filter((z) => z !== 'piernas')) {
    expect(con[zona], zona).toEqual(sin[zona])
    expect(con[zona].diasActivos, zona).toBeNull()
  }
})
