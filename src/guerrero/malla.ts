import type { Campo, DatosZonas, Mezcla, Niveles, Punto, Rejilla, Zona } from './tipos'

const NIVEL_MAXIMO = 5
/** Ancho del borde donde una zona se desvanece. */
const BORDE = 0.055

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

/** Dónde está, en la ilustración musculosa, cada punto del cuerpo delgado. */
export function uvMusculoso(rejilla: Rejilla, campo: Campo): Float32Array {
  return rejilla.posiciones.map((valor, i) => valor + campo.datos[i])
}

/**
 * La malla se mueve hacia la silueta musculosa y cada punto mezcla los dos colores que le corresponden.
 * Así los contornos coinciden en cualquier nivel, en vez de verse dobles.
 */
export function calcularMezcla(rejilla: Rejilla, datos: DatosZonas, niveles: Niveles): Mezcla {
  const posiciones = new Float32Array(rejilla.posiciones)
  const total = posiciones.length / 2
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
    posiciones[i * 2] = x + w * datos.campo.datos[i * 2]
    posiciones[i * 2 + 1] = y + w * datos.campo.datos[i * 2 + 1]
  }
  return { posiciones, mezcla }
}
