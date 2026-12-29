import { expect, test } from 'vitest'
import type { Marca } from '../reglas/tipos.ts'
import { queAvisar } from './decidir.ts'

const alas7 = (fecha: string) => new Date(`${fecha}T07:00:00-06:00`)
const marcas = (...fechas: string[]): Marca[] => fechas.map((fecha) => ({ fecha, creadaEl: fecha, origen: 'boton' }))
const GYM = 'Hoy toca gym'
const EXCEL = 'Sube tu Excel'

// La semana del 4 al 10 de enero de 2027. La anterior queda incumplida, salvo donde se diga.
test.each([
  ['martes, 1 día y hoy sin marcar', '2027-01-05', ['2027-01-04'], { titulo: GYM, cuerpo: 'Llevas 1 de 5 esta semana.', ir: 'inicio' }],
  ['martes, hoy ya marcado', '2027-01-05', ['2027-01-05'], null],
  ['sábado, con 5 días', '2027-01-09', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'], null],
  ['sábado, ya no llega a 5', '2027-01-09', ['2027-01-04'], { titulo: GYM, cuerpo: 'Llevas 1 de 5 esta semana.', ir: 'inicio' }],
  ['domingo, con 5 días', '2027-01-10', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08'],
    { titulo: EXCEL, cuerpo: 'Expórtalo de MacroFactor y cárgalo en la app.', ir: 'subir' }],
  ['domingo, ya marcado', '2027-01-10', ['2027-01-10'], { titulo: EXCEL, cuerpo: 'Expórtalo de MacroFactor y cárgalo en la app.', ir: 'subir' }],
  ['domingo, con 4 días', '2027-01-10', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'],
    { titulo: EXCEL, cuerpo: 'Y hoy puedes cumplir tu semana: llevas 4 de 5.', ir: 'subir' }],
  ['domingo, con 2 días', '2027-01-10', ['2027-01-04', '2027-01-05'], { titulo: EXCEL, cuerpo: 'Llevas 2 de 5 esta semana.', ir: 'subir' }],
  ['lunes, semana pasada pendiente', '2027-01-11', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'],
    { titulo: GYM, cuerpo: 'Si ayer fuiste, márcalo hoy: te falta 1 día para cumplir la semana pasada.', ir: 'inicio' }],
  ['lunes, semana pasada incumplida', '2027-01-11', ['2027-01-04'], { titulo: GYM, cuerpo: 'Llevas 0 de 5 esta semana.', ir: 'inicio' }],
  ['antes de empezar', '2026-12-27', [], null],
] as const)('%s', (_, dia, fechas, esperado) => {
  expect(queAvisar(marcas(...fechas), alas7(dia))).toEqual(esperado)
})

test('usa el día de México aunque en UTC ya sea otro', () => {
  // Sábado 23:30 en México; en UTC ya es domingo.
  expect(queAvisar(marcas('2027-01-04'), new Date('2027-01-10T05:30:00Z'))?.titulo).toBe(GYM)
})
