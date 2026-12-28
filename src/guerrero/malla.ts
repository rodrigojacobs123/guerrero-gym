import type { Zona } from '../reglas/tipos'
import type { Campo, DatosZonas, Mezcla, Niveles, Punto, Rejilla } from './tipos'

const NIVEL_MAXIMO = 5
/** Todas las distancias se miden en anchos de la ilustración, que es más alta que ancha. */
const ALTO_ENTRE_ANCHO = 1.5
/** Hasta dónde llega una zona sobre la piel que no es de ninguna. */
const BORDE = 0.1
/** Ancho de la franja donde dos zonas vecinas se mezclan. Fuera de ella manda una sola. */
const FRANJA = 0.04
/** La cabeza y las partes bloqueadas nunca cambian; el músculo se apaga en esta distancia al acercarse. */
const BORDE_BLOQUEO = 0.03
/** Un triángulo de la malla puede encogerse hasta esta parte de su tamaño; menos, casi se dobla. */
const ENCOGER = 0.1
const PASADAS = 200
/** Cada tantas pasadas sin resolverse, el suavizado abarca un anillo más de puntos. */
const CEDER = 20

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

/** Qué tan lejos queda un punto de la orilla del polígono: negativo adentro, positivo afuera. */
export function distancia(x: number, y: number, poligono: Punto[]): number {
  let dentro = false
  let cerca = Infinity
  const k = ALTO_ENTRE_ANCHO
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [xi, yi] = poligono[i]
    const [xj, yj] = poligono[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
    const dx = xj - xi
    const dy = (yj - yi) * k
    const largo = dx * dx + dy * dy
    const t = largo === 0 ? 0 : Math.min(1, Math.max(0, ((x - xi) * dx + (y - yi) * k * dy) / largo))
    cerca = Math.min(cerca, Math.hypot(x - xi - t * dx, (y - yi) * k - t * dy))
  }
  return dentro ? -cerca : cerca
}

/** 1 hasta la orilla; afuera baja suave hasta 0 en `borde`. */
function desvanecer(lejos: number, borde: number): number {
  const t = 1 - Math.min(1, Math.max(0, lejos) / borde)
  return t * t * (3 - 2 * t)
}

function fraccion(nivel: number | undefined): number {
  if (nivel === undefined || Number.isNaN(nivel)) return 0
  return Math.min(NIVEL_MAXIMO, Math.max(0, nivel)) / NIVEL_MAXIMO
}

/** Aire alrededor de la ilustración para el aura. Igual que MARGEN en arte/componer.py. */
export const MARGEN = 0.12

/** Estira hacia afuera la orilla de la rejilla; el centro queda igual. */
export function conMargen(rejilla: Rejilla, posiciones: Float32Array): Float32Array {
  return posiciones.map((valor, i) => {
    const original = rejilla.posiciones[i]
    if (original === 0) return -MARGEN
    return original === 1 ? 1 + MARGEN : valor
  })
}

/** Dónde está, en la ilustración musculosa, cada punto del cuerpo delgado. */
export function uvMusculoso(rejilla: Rejilla, campo: Campo): Float32Array {
  return rejilla.posiciones.map((valor, i) => valor + campo.datos[i])
}

/** Cuánto le toca a cada zona en cada punto de la malla, de 0 a 1. Entre todas nunca pasan de 1. */
function repartir(rejilla: Rejilla, datos: DatosZonas): Map<Zona, Float32Array> {
  const { posiciones } = rejilla
  const total = posiciones.length / 2
  const zonas = Object.entries(datos.zonas) as [Zona, Punto[][]][]
  const pesos = zonas.map(() => new Float32Array(total))
  const libres = new Uint8Array(total)
  const [x0, y0, x1, y1] = datos.cabeza
  const cabeza: Punto[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  const bloqueadas = [cabeza, ...(datos.bloqueadas ?? [])]

  for (let i = 0; i < total; i++) {
    const x = posiciones[i * 2]
    const y = posiciones[i * 2 + 1]
    const lejos = zonas.map(([, poligonos]) => Math.min(...poligonos.map((p) => distancia(x, y, p))))
    const cerca = Math.min(...lejos)
    const libre = 1 - Math.max(...bloqueadas.map((p) => desvanecer(distancia(x, y, p), BORDE_BLOQUEO)))
    libres[i] = libre > 0 ? 1 : 0
    // La zona más cercana es la dueña del punto; las vecinas solo participan dentro de la franja.
    const partes = lejos.map((d) => Math.max(0, 1 - (d - cerca) / FRANJA))
    const suma = partes.reduce((a, b) => a + b, 0)
    partes.forEach((parte, z) => { pesos[z][i] = (parte / suma) * desvanecer(cerca, BORDE) * libre })
  }
  alisar(rejilla, datos.campo, pesos, libres)
  return new Map(zonas.map(([zona], z) => [zona, pesos[z]]))
}

/**
 * Suaviza el reparto solo donde alguna combinación de zonas doblaría la malla sobre sí misma.
 * Las partes bloqueadas no reciben nada.
 */
function alisar({ posiciones, indices }: Rejilla, campo: Campo, pesos: Float32Array[], libres: Uint8Array): void {
  const ancho = campo.cols + 1
  const total = libres.length
  const alrededor = (n: number) => [n - 1, n + 1, n - ancho, n + ancho].filter((m) => m >= 0 && m < total)
  let revisar = new Uint8Array(total).fill(1)
  for (let pasada = 0; pasada < PASADAS; pasada++) {
    let mover = new Uint8Array(total)
    for (let i = 0; i < indices.length; i += 3) {
      const v = [indices[i], indices[i + 1], indices[i + 2]]
      if (!v.some((n) => revisar[n])) continue
      const activas = pesos.filter((p) => v.some((n) => p[n] > 0))
      for (let bits = 1; bits < 1 << activas.length; bits++) {
        const [a, b, c] = v.map((n) => {
          let w = 0
          activas.forEach((p, z) => { if (bits & (1 << z)) w += p[n] })
          return [posiciones[n * 2] + w * campo.datos[n * 2], posiciones[n * 2 + 1] + w * campo.datos[n * 2 + 1]]
        })
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if (area * campo.cols * campo.filas > ENCOGER) continue
        for (const n of v) mover[n] = 1
        break
      }
    }
    if (!mover.includes(1)) return
    // Si no basta con mover el triángulo, cede también lo que lo rodea.
    for (let anillo = 0; anillo < Math.floor(pasada / CEDER); anillo++) {
      const amplio = mover.slice()
      mover.forEach((si, n) => { if (si) for (const m of alrededor(n)) amplio[m] = 1 })
      mover = amplio
    }
    revisar = new Uint8Array(total)
    const antes = pesos.map((p) => p.slice())
    for (let n = 0; n < total; n++) {
      if (!mover[n]) continue
      const vecinos = alrededor(n)
      for (const m of [n, ...vecinos]) revisar[m] = 1
      if (!libres[n]) continue
      pesos.forEach((p, z) => {
        p[n] = (antes[z][n] + vecinos.reduce((suma, m) => suma + antes[z][m], 0)) / (vecinos.length + 1)
      })
    }
  }
}

/** El reparto no depende de los niveles: se calcula una vez por ilustración. */
const repartos = new WeakMap<DatosZonas, { rejilla: Rejilla; reparto: Map<Zona, Float32Array> }>()

/**
 * La malla se mueve hacia la silueta musculosa y cada punto mezcla los dos colores que le corresponden.
 * Así los contornos coinciden en cualquier nivel, en vez de verse dobles.
 */
export function calcularMezcla(rejilla: Rejilla, datos: DatosZonas, niveles: Niveles): Mezcla {
  let guardado = repartos.get(datos)
  if (guardado?.rejilla !== rejilla) repartos.set(datos, guardado = { rejilla, reparto: repartir(rejilla, datos) })
  const posiciones = new Float32Array(rejilla.posiciones)
  const mezcla = new Float32Array(posiciones.length / 2)
  for (const [zona, pesos] of guardado.reparto) {
    const nivel = fraccion(niveles[zona])
    if (nivel) for (let i = 0; i < mezcla.length; i++) mezcla[i] += nivel * pesos[i]
  }
  for (let i = 0; i < mezcla.length; i++) {
    posiciones[i * 2] += mezcla[i] * datos.campo.datos[i * 2]
    posiciones[i * 2 + 1] += mezcla[i] * datos.campo.datos[i * 2 + 1]
  }
  return { posiciones, mezcla }
}
