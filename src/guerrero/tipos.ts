/** Coordenadas de 0 a 1 sobre la ilustración. */
export type Punto = [number, number]

export type Zona = 'pecho' | 'espalda' | 'hombros' | 'biceps' | 'triceps' | 'antebrazo' | 'trapecio'

/** Nivel de 0 a 5 por zona. Una zona ausente vale 0. */
export type Niveles = Partial<Record<Zona, number>>

/** Desplazamiento de cada punto del cuerpo delgado hasta su pareja en el musculoso. */
export interface Campo {
  cols: number
  filas: number
  /** x, y por vértice, de izquierda a derecha y de arriba abajo. */
  datos: number[]
}

/** Contenido de final/zonas.json, que escribe arte/componer.py. */
export interface DatosZonas {
  cabeza: [number, number, number, number]
  zonas: Partial<Record<Zona, Punto[][]>>
  /** Partes que ninguna zona puede cambiar, como el abdomen: dependen solo de la forma. */
  bloqueadas?: Punto[][]
  campo: Campo
}

export interface Rejilla {
  posiciones: Float32Array
  indices: Uint32Array
}

export interface Mezcla {
  posiciones: Float32Array
  mezcla: Float32Array
}
