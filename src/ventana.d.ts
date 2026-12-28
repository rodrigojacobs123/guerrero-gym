import type { Guerrero } from './guerrero/Guerrero'

declare global {
  interface Window {
    /** Acceso para las pruebas y la consola del navegador. */
    guerrero?: Guerrero
    /** La evolución que se está viendo. */
    cinematica?: { linea: gsap.core.Timeline; guerrero: Guerrero }
  }
}
