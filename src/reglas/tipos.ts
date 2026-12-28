/** Día en México, como 'AAAA-MM-DD'. Se puede comparar y ordenar como texto. */
export type Fecha = string

export type Marca = {
  fecha: Fecha
  /** Día en que se tocó el botón: una marca de ayer solo se deshace ese mismo día. */
  creadaEl: Fecha
  origen: 'boton' | 'inicial'
}

export type Semana = {
  numero: number
  lunes: Fecha
  dias: number
  estado: 'cumplida' | 'incumplida' | 'pendiente' | 'en curso'
}
