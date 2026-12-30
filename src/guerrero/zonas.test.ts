import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import type { Zona } from '../reglas/tipos'
import { calcularMezcla, crearRejilla, distancia } from './malla'
import type { DatosZonas, Niveles, Rejilla } from './tipos'

// El maniquí se dibuja con: .venv/bin/python -m arte.prueba privado/arte/prueba
// Si el arte real está en esta computadora, pasa por las mismas pruebas.
const RAIZ = 'privado/arte'
const artes = ['prueba', 'prueba/espalda', ...readdirSync(RAIZ).flatMap((n) => [n, `${n}/espalda`])
  .filter((n) => n.startsWith('forma') && existsSync(`${RAIZ}/${n}/final/zonas.json`))]

function volteados({ indices }: Rejilla, p: Float32Array): number {
  let total = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 2, indices[i + 1] * 2, indices[i + 2] * 2]
    if ((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1]) <= 0) total++
  }
  return total
}

describe.each(artes)('zonas de %s', (nombre) => {
  const datos: DatosZonas = JSON.parse(readFileSync(`${RAIZ}/${nombre}/final/zonas.json`, 'utf8'))
  const rejilla = crearRejilla(datos.campo.cols, datos.campo.filas)
  const zonas = Object.keys(datos.zonas) as Zona[]
  /** El punto más adentro de cada polígono. */
  const centros = zonas.flatMap((zona) => datos.zonas[zona]!.map((poligono) => {
    let mejor = 0
    let fondo = Infinity
    for (let i = 0; i < rejilla.posiciones.length / 2; i++) {
      const d = distancia(rejilla.posiciones[i * 2], rejilla.posiciones[i * 2 + 1], poligono)
      if (d < fondo) [fondo, mejor] = [d, i]
    }
    return { zona, vertice: mejor }
  }))

  test('tiene las zonas de su vista', () => {
    const espalda = nombre.endsWith('/espalda')
    // Las formas que aún llevan pantalón largo no tienen piernas que crezcan.
    const conPiernas = nombre.startsWith('prueba') || existsSync(`${RAIZ}/${nombre}/piernas.json`)
    expect([...zonas].sort()).toEqual([
      'antebrazo', ...(espalda ? [] : ['biceps']), 'espalda', 'hombros', ...(espalda ? [] : ['pecho']),
      ...(conPiernas ? ['piernas'] : []), 'trapecio', 'triceps',
    ])
  })

  test.each(zonas)('%s sola no marca a las demás', (sola) => {
    const { mezcla } = calcularMezcla(rejilla, datos, { [sola]: 5 })
    for (const { zona, vertice } of centros) {
      if (zona === sola) expect(mezcla[vertice], zona).toBeGreaterThanOrEqual(0.95)
      else expect(mezcla[vertice], zona).toBeLessThanOrEqual(0.05)
    }
  })

  test('todas en 5 llegan al cuerpo musculoso', () => {
    const { mezcla } = calcularMezcla(rejilla, datos, Object.fromEntries(zonas.map((z) => [z, 5])))
    for (const { zona, vertice } of centros) expect(mezcla[vertice], zona).toBeGreaterThanOrEqual(0.95)
  })

  test('ninguna combinación dobla la malla', () => {
    const malas: string[] = []
    for (let bits = 0; bits < 2 ** zonas.length; bits++) {
      const niveles: Niveles = Object.fromEntries(zonas.map((z, i) => [z, bits & (1 << i) ? 5 : 0]))
      const total = volteados(rejilla, calcularMezcla(rejilla, datos, niveles).posiciones)
      if (total) malas.push(`${zonas.filter((z) => niveles[z]).join('+')}: ${total}`)
    }
    expect(malas).toEqual([])
  }, 30_000)
})
