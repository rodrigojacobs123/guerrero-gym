import type { DatosZonas, Mezcla, Niveles, Punto, Rejilla, Zona } from './tipos'

const NIVEL_MAXIMO = 5
/** Ancho del borde donde una zona se desvanece. */
const BORDE = 0.03
/** Alcance de cada par de puntos del contorno. */
const ALCANCE = 0.06

export function crearRejilla(cols: number, filas: number): Rejilla {
  const posiciones = new Float32Array((cols + 1) * (filas + 1) * 2)
  const indices = new Uint32Array(cols * filas * 6)
  let p = 0
  for (let f = 0; f <= filas; f++) {
    for (let c = 0; c <= cols; c++) {
      posiciones[p++] = c / cols
      posiciones[p++] = f / filas
    }
  }
  let i = 0
  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < cols; c++) {
      const a = f * (cols + 1) + c
      const b = a + cols + 1
      indices.set([a, a + 1, b + 1, a, b + 1, b], i)
      i += 6
    }
  }
  return { posiciones, indices }
}

/** 1 dentro del polígono; afuera baja suave hasta 0 en `borde`. */
export function influencia(x: number, y: number, poligono: Punto[], borde = BORDE): number {
  let dentro = false
  let cerca = Infinity
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i]
    const [xj, yj] = poligono[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
    const dx = xj - xi
    const dy = yj - yi
    const largo = dx * dx + dy * dy
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((x - xi) * dx + (y - yi) * dy) / largo))
    cerca = Math.min(cerca, Math.hypot(x - xi - t * dx, y - yi - t * dy))
  }
  if (dentro) return 1
  const t = 1 - Math.min(1, cerca / borde)
  return t * t * (3 - 2 * t)
}

function fraccion(nivel: number | undefined): number {
  if (nivel === undefined || Number.isNaN(nivel)) return 0
  return Math.min(NIVEL_MAXIMO, Math.max(0, nivel)) / NIVEL_MAXIMO
}

/** Cuánto se corre cada punto entre la ilustración delgada y la musculosa. */
function desplazamiento(x: number, y: number, pares: DatosZonas['pares']): Punto {
  let suma = 0
  let dx = 0
  let dy = 0
  for (const { de, a } of pares) {
    const peso = Math.exp(-((x - de[0]) ** 2 + (y - de[1]) ** 2) / (2 * ALCANCE ** 2))
    suma += peso
    dx += peso * (a[0] - de[0])
    dy += peso * (a[1] - de[1])
  }
  const divisor = Math.max(1, suma)
  return [dx / divisor, dy / divisor]
}

export function calcularMezcla(rejilla: Rejilla, datos: DatosZonas, niveles: Niveles): Mezcla {
  const { posiciones } = rejilla
  const total = posiciones.length / 2
  const uvDelgado = new Float32Array(posiciones)
  const uvMusculoso = new Float32Array(posiciones)
  const mezcla = new Float32Array(total)
  const zonas = Object.entries(datos.zonas) as [Zona, Punto[][]][]

  for (let i = 0; i < total; i++) {
    const x = posiciones[i * 2]
    const y = posiciones[i * 2 + 1]
    let suma = 0
    let peso = 0
    for (const [zona, poligonos] of zonas) {
      const fuerza = Math.max(0, ...poligonos.map((p) => influencia(x, y, p)))
      suma += fuerza
      peso += fuerza * fraccion(niveles[zona])
    }
    const w = peso / Math.max(1, suma)
    mezcla[i] = w

    const [dx, dy] = desplazamiento(x, y, datos.pares)
    uvDelgado[i * 2] = x - w * dx
    uvDelgado[i * 2 + 1] = y - w * dy
    uvMusculoso[i * 2] = x + (1 - w) * dx
    uvMusculoso[i * 2 + 1] = y + (1 - w) * dy
  }
  return { uvDelgado, uvMusculoso, mezcla }
}
