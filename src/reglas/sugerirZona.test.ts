import { describe, expect, test } from 'vitest'
import { sugerirZona } from './sugerirZona.ts'

describe('sugerirZona', () => {
  test.each([
    ['Back Squat', 'piernas'], ['Leg Press', 'piernas'], ['Lying Leg Curl', 'piernas'], ['Seated Calf Raise', 'piernas'],
    ['Romanian Deadlift', 'piernas'], ['Hip Thrust', 'piernas'], ['Sentadilla búlgara', 'piernas'], ['Extensión de piernas', 'piernas'],
    ['Decline Bench Press', 'pecho'], ['Push-Up', 'pecho'], ['Cable Crossover', 'pecho'], ['Press de banca', 'pecho'],
    ['Seated Cable Row', 'espalda'], ['Chin Up', 'espalda'], ['Close Grip Lat Pulldown', 'espalda'], ['Shoulder Width Pulldown', 'espalda'], ['Jalón al pecho', 'espalda'],
    ['Arnold Press', 'hombros'], ['Front Raise', 'hombros'], ['Band Face Pull', 'hombros'], ['Reverse Fly', 'hombros'], ['Close Grip Overhead Press', 'hombros'], ['Elevación lateral', 'hombros'],
    ['Cable Hammer Curl', 'biceps'], ['Curl de bíceps', 'biceps'],
    ['Skull Crusher', 'triceps'], ['Rope Pushdown', 'triceps'], ['Overhead Triceps Extension', 'triceps'], ['Close-Grip Bench Press', 'triceps'],
    ['Reverse Wrist Curl', 'antebrazo'], ['Cable Shrug', 'trapecio'],
  ])('%s va a %s', (ejercicio, zona) => expect(sugerirZona(ejercicio)).toBe(zona))

  test.each(['Cable Crunch', 'Hanging Leg Raise', 'Plank', 'Elevación de piernas'])('%s es abdomen: sin zona', (ejercicio) =>
    expect(sugerirZona(ejercicio)).toBeNull())

  test.each(['Deadlift', 'Trap Bar Deadlift', 'Peso muerto', 'Dip', 'Upright Row', 'Pullover', 'Kickback', 'Press de prueba', 'Algo nuevo', ''])(
    'de "%s" no sugiere nada: mejor preguntar', (ejercicio) => expect(sugerirZona(ejercicio)).toBeUndefined())

  test('no distingue mayúsculas, acentos ni guiones', () => {
    for (const nombre of ['PULL-UP', 'pull up', 'Pullup']) expect(sugerirZona(nombre)).toBe('espalda')
    expect(sugerirZona('EXTENSION DE TRICEPS')).toBe(sugerirZona('Extensión de tríceps'))
  })
})
