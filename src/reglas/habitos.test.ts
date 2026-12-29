import { expect, test } from 'vitest'
import { HISTORIAL_VACIO } from '../excel/fusionar.ts'
import { evaluarSemanas } from './asistencia.ts'
import { calcularEstado } from './estado.ts'
import { cuentaEl, habitosDeHoy, vigenciaEn } from './habitos.ts'
import type { Fecha, Habito, Marca, Vigencia } from './tipos.ts'

// Semana 1: del lunes 28 de diciembre al domingo 3 de enero.
const SEMANA = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']
const LUNES = '2027-01-04'
const MARTES = '2027-01-05'
const DOMINGO = SEMANA[6]
const mediodia = (fecha: Fecha) => new Date(`${fecha}T18:00:00Z`)

const ejercicio = (...fechas: Fecha[]): Marca[] => fechas.map((fecha) => ({ fecha, creadaEl: fecha, origen: 'boton' }))
const habito = (vigencias: Vigencia[], totales: Record<Fecha, number>, clase: Habito['clase'] = 'hecho'): Habito =>
  ({ id: 'leer', nombre: 'Leer', clase, vigencias, totales })
const leer = (dias: number, ...fechas: Fecha[]) => habito([{ desde: SEMANA[0], dias }], Object.fromEntries(fechas.map((f) => [f, 1])))
const estadoDe = (marcas: Marca[], habitos: Habito[], hoy: Fecha) => evaluarSemanas(marcas, hoy, undefined, habitos)[0].estado

test('la vigencia empieza en su lunes y termina al quitarlo', () => {
  const h = habito([{ desde: LUNES, dias: 3 }, { desde: '2027-01-18', dias: 0 }], {})
  expect(vigenciaEn(h, DOMINGO)).toBeNull()
  expect(vigenciaEn(h, LUNES)?.dias).toBe(3)
  expect(vigenciaEn(h, '2027-01-17')?.dias).toBe(3)
  expect(vigenciaEn(h, '2027-01-18')).toBeNull()
})

test('una cantidad cuenta al llegar a la meta que estaba vigente ese día', () => {
  const agua = habito([{ desde: SEMANA[0], dias: 1, cantidad: 2, unidad: 'L' }, { desde: LUNES, dias: 1, cantidad: 3, unidad: 'L' }],
    { [SEMANA[0]]: 2, [SEMANA[1]]: 1.99, [LUNES]: 2, [MARTES]: 3, '2026-12-27': 5 }, 'cantidad')
  expect([SEMANA[0], SEMANA[1], LUNES, MARTES, '2026-12-27'].map((f) => cuentaEl(agua, f))).toEqual([true, false, false, true, false])
  expect(estadoDe(ejercicio(...SEMANA.slice(0, 5)), [agua], MARTES)).toBe('cumplida')
})

const cinco = ejercicio(...SEMANA.slice(0, 5))
const cuatro = cinco.slice(0, 4)
const tres = SEMANA.slice(0, 3)
const casos: [string, Marca[], Habito[], Fecha, string][] = [
  ['ejercicio 5/5 y lectura 4/4', cinco, [leer(4, ...SEMANA.slice(0, 4))], MARTES, 'cumplida'],
  ['ejercicio 5/5 y lectura 3/4, ya cerró', cinco, [leer(4, ...tres)], MARTES, 'incumplida'],
  ['ejercicio 4/5 y lectura 4/4, ya cerró', cuatro, [leer(4, ...SEMANA.slice(0, 4))], MARTES, 'incumplida'],
  ['a los dos les falta el domingo', cuatro, [leer(4, ...tres)], LUNES, 'pendiente'],
  ['solo falta el domingo de lectura', [...cuatro, ...ejercicio(DOMINGO)], [leer(4, ...tres)], LUNES, 'pendiente'],
  ['se marcaron los dos domingos', [...cuatro, ...ejercicio(DOMINGO)], [leer(4, ...tres, DOMINGO)], LUNES, 'cumplida'],
  ['a la lectura le faltan dos', cuatro, [leer(4, ...tres.slice(0, 2))], LUNES, 'incumplida'],
  ['el domingo de lectura ya cuenta y no alcanza', cinco, [leer(4, ...tres.slice(0, 2), DOMINGO)], LUNES, 'incumplida'],
  ['uno de dos hábitos falla', cinco, [leer(1, SEMANA[0]), leer(7)], MARTES, 'incumplida'],
]
test.each(casos)('%s', (_, marcas, habitos, hoy, estado) => {
  expect(estadoDe(marcas, habitos, hoy)).toBe(estado)
})

test('creado un miércoles, cuenta desde el lunes; quitado un jueves, cuenta hasta el domingo', () => {
  const nuevo = habito([{ desde: LUNES, dias: 3 }], {})
  expect(evaluarSemanas(cinco, MARTES, undefined, [nuevo]).map((s) => [s.estado, s.habitos])).toEqual([
    ['cumplida', []], ['en curso', [{ id: 'leer', dias: 0, meta: 3 }]],
  ])
  const quitado = habito([{ desde: SEMANA[0], dias: 3 }, { desde: LUNES, dias: 0 }], {})
  expect(evaluarSemanas(cinco, MARTES, undefined, [quitado]).map((s) => [s.estado, s.habitos])).toEqual([
    ['incumplida', [{ id: 'leer', dias: 0, meta: 3 }]], ['en curso', []],
  ])
})

test('toca hoy lo que empezó el día por debajo de su meta', () => {
  const con = (id: string, dias: number, ...fechas: Fecha[]) => ({ ...leer(dias, ...fechas), id })
  const hoy = SEMANA[2]
  expect(habitosDeHoy([
    con('listo', 2, SEMANA[0], SEMANA[1]), con('falta', 4, SEMANA[0], SEMANA[1]), con('completado hoy', 2, SEMANA[0], hoy),
    { ...habito([{ desde: LUNES, dias: 3 }], {}), id: 'aún no empieza' },
  ], hoy)).toEqual({ tocan: ['falta', 'completado hoy'], hechos: ['completado hoy'] })
})

test('el aura promedia el avance de todos', () => {
  const datos = { marcas: cinco, historial: HISTORIAL_VACIO, tabla: {} }
  const e = calcularEstado({ ...datos, habitos: [leer(4, SEMANA[0], SEMANA[1])] }, mediodia(SEMANA[4]))
  expect(e.avance).toBe(0.75)
  expect(e.aura).toBeCloseTo(0.2 + 0.25 * 0.75, 10)
})

test('una semana fallada por un hábito resta lo mismo que una sin ejercicio', () => {
  const datos = { marcas: cinco, historial: HISTORIAL_VACIO, tabla: {} }
  expect(calcularEstado({ ...datos, habitos: [leer(4)] }, mediodia(MARTES))).toMatchObject({ puntos: 0, racha: 0, deuda: 1 })
  expect(calcularEstado(datos, mediodia(MARTES))).toMatchObject({ puntos: 1, racha: 1, deuda: 0 })
})

test('sin hábitos vigentes, todo queda como antes', () => {
  const datos = { marcas: cinco, historial: HISTORIAL_VACIO, tabla: {} }
  const antes = calcularEstado(datos, mediodia(MARTES))
  expect(calcularEstado({ ...datos, habitos: [] }, mediodia(MARTES))).toEqual(antes)
  expect(calcularEstado({ ...datos, habitos: [habito([{ desde: '2027-01-11', dias: 3 }], {})] }, mediodia(MARTES))).toEqual(antes)
})
