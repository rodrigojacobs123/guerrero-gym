import { expect, test } from 'vitest'
import { calcularAvisos } from '../app/avisos.ts'
import { aDatos } from '../datos/acciones.ts'
import { REGLAS } from '../reglas/config.ts'
import { calcularEstado } from '../reglas/estado.ts'
import { ZONAS } from '../reglas/tipos.ts'
import { AL_EMPEZAR, avanzar, hastaForma, type Simulada } from './simular.ts'

const estado = ({ guardado, ahora }: Simulada) => calcularEstado(aDatos(guardado), ahora)
const cumplir = (s: Simulada, semanas: number) => Array.from({ length: semanas }).reduce<Simulada>((previa) => avanzar(previa, 'cumplida'), s)
const niveles = (s: Simulada) => ZONAS.map((z) => estado(s).zonas[z].nivelVisible)

test('empieza de cero el primer lunes', () => {
  expect(estado(AL_EMPEZAR)).toMatchObject({ hoy: REGLAS.inicio, forma: 1, puntos: 0, racha: 0, records: [] })
  expect(niveles(AL_EMPEZAR)).toEqual(ZONAS.map(() => 0))
})

test('cada semana cumplida pasa por las reglas reales: 4 llegan a la forma 2', () => {
  expect(estado(cumplir(AL_EMPEZAR, 3))).toMatchObject({ forma: 1, puntos: 3 })
  expect(estado(cumplir(AL_EMPEZAR, 4))).toMatchObject({ hoy: '2027-01-25', forma: 2, puntos: 4, racha: 4 })
})

test('llega a cada forma en la semana que dicen los umbrales', () => {
  let s = AL_EMPEZAR
  for (const [i, umbral] of REGLAS.umbralesForma.entries()) {
    s = hastaForma(s, i + 1)
    expect(estado(s)).toMatchObject({ forma: i + 1, puntos: umbral })
    expect(estado(s).semanas.filter((x) => x.estado === 'cumplida')).toHaveLength(umbral)
  }
  expect(hastaForma(s, 7)).toBe(s)
})

test('las 7 zonas de pesas crecen al cumplir, sin saltos, hasta el nivel 5', () => {
  const dePesas = (s: Simulada) => ZONAS.filter((z) => z !== 'piernas').map((z) => estado(s).zonas[z].nivelVisible)
  expect(dePesas(cumplir(AL_EMPEZAR, 3))).toEqual(Array(7).fill(1))
  expect(dePesas(cumplir(AL_EMPEZAR, 18))).toEqual(Array(7).fill(5))
  expect(estado(cumplir(AL_EMPEZAR, 3)).records.length).toBeGreaterThan(0)
})

test('una semana fallada baja el aura y un nivel visible en todas las zonas; cumplir lo recupera', () => {
  const bien = cumplir(AL_EMPEZAR, 10)
  const mal = avanzar(bien, 'incumplida')
  expect(estado(mal).aura).toBeLessThan(estado(bien).aura)
  expect(niveles(mal)).toEqual(niveles(bien).map((n) => n - 1))
  expect(estado(mal)).toMatchObject({ forma: 3, puntos: 10, racha: 0 })
  expect(niveles(avanzar(mal, 'cumplida'))[0]).toBeGreaterThanOrEqual(niveles(bien)[0])
})

test('no inventa avisos que pidan hacer algo', () => {
  for (const s of [AL_EMPEZAR, cumplir(AL_EMPEZAR, 5), avanzar(cumplir(AL_EMPEZAR, 5), 'incumplida')])
    expect(calcularAvisos(estado(s), s.guardado)).toEqual([])
})

test('un año completo se calcula sin que se sienta', () => {
  const inicio = performance.now()
  const s = hastaForma(AL_EMPEZAR, 6)
  estado(s)
  expect(performance.now() - inicio).toBeLessThan(1500)
})

test('cada semana cumplida lleva 2 días de cardio: las piernas crecen durante el año', () => {
  const piernas = (semanas: number) => estado(cumplir(AL_EMPEZAR, semanas)).zonas.piernas
  expect(piernas(3)).toMatchObject({ diasActivos: 6, nivelVisible: 0 })
  expect(piernas(4)).toMatchObject({ diasActivos: 8, nivelVisible: 1 })
  expect(piernas(48)).toMatchObject({ diasActivos: 96, nivelVisible: 5 })
  expect(estado(avanzar(AL_EMPEZAR, 'incumplida')).zonas.piernas.diasActivos).toBe(0)
})
