const AZUL = '#2F7BFF'
const ORO = '#F2B632'
const azul = { aura: AZUL, nucleo: '#9CC8FF', borde: null }
const oro = { aura: ORO, nucleo: '#FFCF66', borde: AZUL }

export type EfectosDeForma = {
  aura: string
  /** Donde el aura es más intensa. */
  nucleo: string
  /** Color de las puntas de las llamas, si es distinto. */
  borde: string | null
  /** Cuánto suben las llamas; 1 es la forma 1. */
  altura: number
  /** Cuánta luz se extiende alrededor; 1 es la forma 1. */
  densidad: number
  particulas: number
  /** Los que caen solos. Al marcar un día hay más, en cualquier forma. */
  rayosPorMinuto: number
  halo: 'no' | 'partido' | 'completo'
  /** Energía que cae desde la cintura. */
  manto: boolean
  /** Luz vertical detrás de todo. */
  columna: boolean
}

/** Cómo se ve la energía de cada forma. Aquí se ajusta; el dibujo no repite estos valores. */
export const FORMAS_VISUALES: readonly EfectosDeForma[] = [
  { ...azul, altura: 1, densidad: 1, particulas: 80, rayosPorMinuto: 0, halo: 'no', manto: false, columna: false },
  { ...azul, altura: 1.2, densidad: 1.6, particulas: 100, rayosPorMinuto: 4, halo: 'no', manto: false, columna: false },
  { ...azul, altura: 1.4, densidad: 2.6, particulas: 110, rayosPorMinuto: 15, halo: 'no', manto: false, columna: false },
  { ...oro, altura: 1.5, densidad: 2.6, particulas: 120, rayosPorMinuto: 20, halo: 'no', manto: false, columna: false },
  { ...oro, altura: 1.7, densidad: 3, particulas: 140, rayosPorMinuto: 45, halo: 'partido', manto: false, columna: false },
  { ...oro, altura: 2, densidad: 3.4, particulas: 160, rayosPorMinuto: 60, halo: 'completo', manto: true, columna: true },
]

/** De 1 a 6, como en las reglas del juego. */
export type NumeroDeForma = 1 | 2 | 3 | 4 | 5 | 6
