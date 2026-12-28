import gsap from 'gsap'
import { FORMAS_VISUALES, type NumeroDeForma } from './formas'
import type { Guerrero } from './Guerrero'

export interface Capas {
  /** Todo lo que se ve; al final se desvanece y deja ver la app. */
  raiz: HTMLElement
  lienzo: HTMLElement
  destello: HTMLElement
  nombre: HTMLElement
}

type Opciones = {
  guerrero: Guerrero
  capas: Capas
  /** Pone en escena la forma nueva, ya cargada. */
  cambiar: () => void
  /** La forma a la que llega. */
  forma: NumeroDeForma
  /** Intensidad con la que se queda al final, de 0 a 1. */
  aura: number
  reducido: boolean
  alTerminar: () => void
}

const AL_EMPEZAR = 0.25
/** El destello tapa la pantalla en este instante: aquí cambia el dibujo. */
const CAMBIO = 4.13

/** Los 8 segundos de una evolución. Con movimiento reducido solo hay fundidos. */
export function crearCinematica({ guerrero, capas, cambiar, forma, aura, reducido, alTerminar }: Opciones): gsap.core.Timeline {
  const { raiz, lienzo, destello, nombre } = capas
  const luz = { aura: AL_EMPEZAR, contraluz: 0, oscuro: 0 }
  const pintar = () => {
    guerrero.fijarAura(luz.aura)
    guerrero.fijarContraluz(luz.contraluz)
    guerrero.oscurecer(luz.oscuro)
  }
  guerrero.fijarMovimientoReducido(reducido)
  pintar()
  gsap.set([destello, nombre], { opacity: 0 })

  const linea = gsap.timeline({ onUpdate: pintar, onComplete: alTerminar })
  linea
    .to(luz, { aura: 1, oscuro: 1, duration: 2.5, ease: 'power2.in' }, 0)
    .to(luz, { contraluz: 1, duration: 0.8, ease: 'power2.inOut' }, 2.5)

  if (reducido) {
    linea
      .to(lienzo, { opacity: 0, duration: 0.7, ease: 'sine.in' }, CAMBIO - 0.7)
      .call(cambiar, undefined, CAMBIO)
      .to(lienzo, { opacity: 1, duration: 1, ease: 'sine.out' }, CAMBIO + 0.1)
      .to(luz, { contraluz: 0, duration: 1.6, ease: 'sine.inOut' }, CAMBIO + 0.3)
  } else {
    destello.style.background = FORMAS_VISUALES[forma - 1].nucleo
    linea
      .to(lienzo, { scale: 1.12, duration: 4, ease: 'power1.in' }, 0)
      .to(lienzo, { x: 'random(-3, 3)', y: 'random(-2, 2)', duration: 0.05, ease: 'none', repeat: 44, repeatRefresh: true }, 1.75)
      .set(lienzo, { x: 0, y: 0 }, 4.05)
      .call(() => guerrero.fijarRayos(true), undefined, 2.5)
      // Un solo pulso: varios destellos seguidos pueden hacer daño.
      .to(destello, { opacity: 1, duration: 0.1, ease: 'power2.in' }, 4)
      .call(cambiar, undefined, CAMBIO)
      .set(luz, { contraluz: 0 }, CAMBIO)
      .to(destello, { opacity: 0, duration: 0.6, ease: 'power2.out' }, 4.18)
      .to(lienzo, { scale: 1, duration: 2.6, ease: 'power3.out' }, 4.2)
      .call(() => guerrero.fijarRayos(false), undefined, 5.6)
  }

  return linea
    .to(luz, { oscuro: 0, duration: 2.6, ease: 'sine.inOut' }, 4.4)
    .fromTo(nombre, { opacity: 0, y: reducido ? 0 : 18 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', immediateRender: false }, 6.4)
    .to(luz, { aura, duration: 1, ease: 'sine.inOut' }, 6.6)
    .to(raiz, { opacity: 0, duration: 0.4, ease: 'sine.in' }, 7.6)
}
