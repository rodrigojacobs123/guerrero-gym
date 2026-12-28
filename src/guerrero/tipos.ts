/** Coordenadas de 0 a 1 sobre la ilustración. */
export type Punto = [number, number]

export type Zona = 'pecho' | 'espalda' | 'hombros' | 'biceps' | 'triceps' | 'antebrazo' | 'trapecio'

/** Nivel de 0 a 5 por zona. Una zona ausente vale 0. */
export type Niveles = Partial<Record<Zona, number>>

/** Contenido de zonas.json, marcado a mano sobre cada forma. */
export interface DatosZonas {
  cabeza: [number, number, number, number]
  zonas: Partial<Record<Zona, Punto[][]>>
  /** Un punto del contorno delgado y el mismo punto en el musculoso. */
  pares: { de: Punto; a: Punto }[]
  pelo: Punto[]
  ojos: Punto[]
}

export interface Rejilla {
  posiciones: Float32Array
  indices: Uint32Array
}

export interface Mezcla {
  uvDelgado: Float32Array
  uvMusculoso: Float32Array
  mezcla: Float32Array
}
