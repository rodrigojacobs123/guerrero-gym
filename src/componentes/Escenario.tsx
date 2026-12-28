import gsap from 'gsap'
import { useEffect, useRef, useState } from 'react'
import type { Fuentes } from '../app/usarArte'
import type { Vista } from '../datos/arte'
import type { NumeroDeForma } from '../guerrero/formas'
import { ArteFaltante, Guerrero } from '../guerrero/Guerrero'
import type { Niveles } from '../guerrero/tipos'
import './Escenario.css'

const REDUCIR = '(prefers-reduced-motion: reduce)'
const SIN_ARTE = 'Aún no está el arte de tu guerrero.'

type Props = {
  fuentes: Fuentes
  /** De 1 a 6: decide su energía. */
  forma: NumeroDeForma
  /** Está bajando del repo privado. */
  descargando: boolean
  niveles: Niveles
  /** De 0 a 1. */
  aura: number
  /** Falso cuando otra pantalla lo tapa: deja de dibujar para no gastar batería. */
  activo: boolean
  /** Cada vez que cambia, el aura estalla un momento. */
  destello: number
  /** El dibujo de esta forma no se pudo abrir. */
  alFallar: (forma: number) => void
}

export function Escenario({ fuentes: { frente, espalda }, forma, descargando, niveles, aura, activo, destello, alFallar }: Props) {
  const fallar = useRef(() => {})
  fallar.current = () => alFallar(forma)
  const caja = useRef<HTMLDivElement>(null)
  const [guerrero, setGuerrero] = useState<Guerrero | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [vista, setVista] = useState<Vista>('frente')

  useEffect(() => {
    if (!frente) return setMensaje(frente === null ? SIN_ARTE : '')
    let vigente = true
    setMensaje('')
    setVista('frente')
    const creacion = Guerrero.crear(caja.current!, { fuente: frente, vista: 'frente' })
    creacion.then((nuevo) => {
      if (!vigente) return
      setGuerrero(nuevo)
    }, (e: Error) => {
      if (!vigente) return
      const sinDibujo = e instanceof ArteFaltante
      setMensaje(sinDibujo ? SIN_ARTE : e.message)
      if (sinDibujo) fallar.current()
    })
    return () => {
      vigente = false
      setGuerrero(null)
      creacion.then((nuevo) => nuevo.destruir(), () => {})
    }
  }, [frente])

  useEffect(() => {
    if (!guerrero) return
    const ajuste = matchMedia(REDUCIR)
    const aplicar = () => guerrero.fijarMovimientoReducido(ajuste.matches)
    aplicar()
    ajuste.addEventListener('change', aplicar)
    return () => ajuste.removeEventListener('change', aplicar)
  }, [guerrero])

  useEffect(() => guerrero?.fijarForma(forma), [guerrero, forma])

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

  // Al final: quien lo encuentre aquí ya tiene aplicado todo lo de arriba.
  useEffect(() => {
    if (guerrero && import.meta.env.DEV) window.guerrero = guerrero
  }, [guerrero])

  const puedeGirar = guerrero !== null && Boolean(frente && espalda)
  const girar = () => {
    if (!guerrero || !frente || !espalda) return
    const nueva = vista === 'frente' ? 'espalda' : 'frente'
    setVista(nueva)
    guerrero.cambiarVista(nueva === 'frente' ? frente : espalda, nueva).catch(() => setVista(guerrero.vistaActual()))
  }

  return (
    <div className="escena">
      <div className="lienzo" ref={caja} onClick={puedeGirar ? girar : undefined} />
      {puedeGirar && (
        <button type="button" className="girar" onClick={girar}>{vista === 'frente' ? 'Ver espalda' : 'Ver frente'}</button>
      )}
      {mensaje && <p>{mensaje === SIN_ARTE && descargando ? 'Descargando a tu guerrero…' : mensaje}</p>}
    </div>
  )
}
