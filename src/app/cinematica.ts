/** La forma más alta que se puede dibujar, sin pasar de la alcanzada. Sin arte de ninguna, la 1. */
export const formaVisible = (alcanzada: number, conArte: number[]) =>
  Math.max(1, ...conArte.filter((forma) => forma <= alcanzada))

/** La evolución que falta enseñar. Espera a que esté el arte; si se saltó alguna, solo la última. */
export const cinematicaPendiente = (alcanzada: number, visible: number, vista: number) =>
  visible === alcanzada && visible > vista ? visible : null

/** Las que ya se pueden repetir: hace falta su dibujo y el de alguna forma anterior de la cual partir. */
export const evolucionesListas = (alcanzada: number, conArte: number[]) =>
  conArte.filter((forma) => forma <= alcanzada && conArte.some((otra) => otra < forma))

const FALTAN_POCOS = 2

/** Primero la que se está usando, luego las anteriores y al final la siguiente, si ya viene cerca. */
export function formasPorBajar(alcanzada: number, puntosQueFaltan: number | null): number[] {
  const formas = Array.from({ length: alcanzada }, (_, i) => alcanzada - i)
  return puntosQueFaltan !== null && puntosQueFaltan <= FALTAN_POCOS ? [...formas, alcanzada + 1] : formas
}

type Espera = {
  alcanzada: number
  visible: number
  descargando: boolean
  /** Ya se buscó en el repositorio y no estaba. */
  buscada: boolean
  conToken: boolean
  /** GitHub rechazó el token: venció o no tiene permiso. */
  conProblema?: boolean
  /** Está en el teléfono, pero no abre. */
  danada?: boolean
}

export function textoDeEspera({ alcanzada, visible, descargando, buscada, conToken, conProblema, danada }: Espera): string | null {
  if (visible >= alcanzada) return null
  const motivo = danada && !descargando ? 'Su dibujo no se pudo abrir.'
    : !conToken ? 'Conecta tu repositorio en Ajustes para verla.'
    : conProblema ? 'Revisa tu token en Ajustes para verla.'
    : descargando ? 'Descargando su dibujo…'
    : buscada ? 'Su dibujo todavía no está en tu repositorio.'
    : 'Conéctate a internet para verla.'
  return `Alcanzaste la forma ${alcanzada}. ${motivo}`
}
