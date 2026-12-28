import gsap from 'gsap'
import { useEffect, useRef, useState } from 'react'
import { ArteFaltante, Guerrero, type FuenteDeArte } from '../guerrero/Guerrero'
import type { Niveles } from '../guerrero/tipos'
import './Escenario.css'

const REDUCIR = '(prefers-reduced-motion: reduce)'
const SIN_ARTE = 'Aún no está el arte de tu guerrero.'

type Props = {
  /** null si todavía no hay arte en el teléfono; undefined mientras se busca. */
  fuente: FuenteDeArte | null | undefined
  /** Está bajando del repo privado. */
  descargando: boolean
  niveles: Niveles
  /** De 0 a 1. */
  aura: number
  /** Falso cuando otra pantalla lo tapa: deja de dibujar para no gastar batería. */
  activo: boolean
  /** Cada vez que cambia, el aura estalla un momento. */
  destello: number
}

export function Escenario({ fuente, descargando, niveles, aura, activo, destello }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const [guerrero, setGuerrero] = useState<Guerrero | null>(null)
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    if (!fuente) return setMensaje(fuente === null ? SIN_ARTE : '')
    let vigente = true
    setMensaje('')
    const creacion = Guerrero.crear(caja.current!, fuente)
    creacion.then((nuevo) => {
      if (!vigente) return
      setGuerrero(nuevo)
      if (import.meta.env.DEV) window.guerrero = nuevo
    }, (e: Error) => vigente && setMensaje(e instanceof ArteFaltante ? SIN_ARTE : e.message))
    return () => {
      vigente = false
      setGuerrero(null)
      creacion.then((nuevo) => nuevo.destruir(), () => {})
    }
  }, [fuente])

  useEffect(() => {
    if (!guerrero) return
    const ajuste = matchMedia(REDUCIR)
    const aplicar = () => guerrero.fijarMovimientoReducido(ajuste.matches)
    aplicar()
    ajuste.addEventListener('change', aplicar)
    return () => ajuste.removeEventListener('change', aplicar)
  }, [guerrero])

  useEffect(() => guerrero?.pausar(!activo), [guerrero, activo])

  const clave = JSON.stringify(niveles)
  useEffect(() => guerrero?.fijarNiveles(JSON.parse(clave)), [guerrero, clave])

  const ultimoDestello = useRef(destello)
  useEffect(() => {
    if (!guerrero) return
    const estalla = destello !== ultimoDestello.current && !matchMedia(REDUCIR).matches
    ultimoDestello.current = destello
    const valor = { aura: guerrero.auraActual() }
    const pintar = () => guerrero.fijarAura(valor.aura)
    const linea = gsap.timeline({ onUpdate: pintar })
    if (estalla) {
      guerrero.fijarRayos(true)
      linea.to(valor, { aura: 1, duration: 0.25, ease: 'power3.out' })
        .to(valor, { aura, duration: 1.4, ease: 'power2.inOut' }, '+=0.5')
        .call(() => guerrero.fijarRayos(false), [], 1.3)
    } else linea.to(valor, { aura, duration: 0.6 })
    return () => {
      linea.kill()
      guerrero.fijarRayos(false)
    }
  }, [guerrero, aura, destello])

  return (
    <div className="escena">
      <div className="lienzo" ref={caja} />
      {mensaje && <p>{mensaje === SIN_ARTE && descargando ? 'Descargando a tu guerrero…' : mensaje}</p>}
    </div>
  )
}
