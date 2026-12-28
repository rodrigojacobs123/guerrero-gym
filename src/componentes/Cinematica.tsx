import { useEffect, useRef } from 'react'
import { FORMAS } from '../app/textos'
import { crearCinematica } from '../guerrero/cinematica'
import type { NumeroDeForma } from '../guerrero/formas'
import { Guerrero, type FuenteDeArte } from '../guerrero/Guerrero'
import type { Niveles } from '../guerrero/tipos'
import './Cinematica.css'

export type Escena = { forma: NumeroDeForma; fuente: FuenteDeArte }

type Props = {
  desde: Escena
  hacia: Escena
  niveles: Niveles
  /** De 0 a 1, para terminar como se verá en Inicio. */
  aura: number
  /** Se vio completa o se saltó. */
  alTerminar: () => void
  /** No se pudo dibujar: se quita sin darla por vista. */
  alFallar: () => void
}

/** La evolución a una forma, sobre toda la app. Lo que recibe al montarse no cambia a media función. */
export function Cinematica(props: Props) {
  const { forma } = props.hacia
  const inicial = useRef(props)
  const salidas = useRef(props)
  salidas.current = props
  const raiz = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLDivElement>(null)
  const destello = useRef<HTMLDivElement>(null)
  const nombre = useRef<HTMLDivElement>(null)

  useEffect(() => raiz.current?.focus({ preventScroll: true }), [])

  useEffect(() => {
    const { desde, hacia, niveles, aura } = inicial.current
    let vigente = true
    let guerrero: Guerrero | undefined
    let linea: gsap.core.Timeline | undefined
    const montar = async () => {
      const nuevo = await Guerrero.crear(lienzo.current!, { fuente: desde.fuente, vista: 'frente' })
      if (!vigente) return nuevo.destruir()
      guerrero = nuevo
      guerrero.fijarForma(desde.forma)
      guerrero.fijarNiveles(niveles, 0)
      const cambiar = await guerrero.prepararForma(hacia.fuente, hacia.forma)
      if (!vigente) return
      linea = crearCinematica({
        guerrero, cambiar, aura, forma: hacia.forma,
        capas: { raiz: raiz.current!, lienzo: lienzo.current!, destello: destello.current!, nombre: nombre.current! },
        reducido: matchMedia('(prefers-reduced-motion: reduce)').matches,
        alTerminar: () => salidas.current.alTerminar(),
      })
      if (import.meta.env.DEV) window.cinematica = { linea, guerrero }
    }
    montar().catch(() => vigente && salidas.current.alFallar())
    return () => {
      vigente = false
      linea?.kill()
      guerrero?.destruir()
      if (import.meta.env.DEV) window.cinematica = undefined
    }
  }, [])

  return (
    <div className="cinematica" role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={`Evolución a ${FORMAS[forma - 1]}`} ref={raiz}>
      <div className="lienzo" ref={lienzo} />
      <div className="destello" ref={destello} />
      <div className="nombre" ref={nombre}>
        <p>Forma {forma} de {FORMAS.length}</p>
        <h2>{FORMAS[forma - 1]}</h2>
      </div>
      <button type="button" onClick={() => props.alTerminar()}>Saltar</button>
    </div>
  )
}
