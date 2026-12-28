import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { FORMAS, NOMBRE_ZONA } from '../app/textos'
import { carpetaDe } from '../datos/arte'
import type { NumeroDeForma } from '../guerrero/formas'
import { ArteFaltante, Guerrero } from '../guerrero/Guerrero'
import type { Zona } from '../reglas/tipos'
import './demo.css'

const SEGUNDOS_CRECER = 6
const ZONAS = Object.keys(NOMBRE_ZONA) as Zona[]
const todasEn = (nivel: number) => Object.fromEntries(ZONAS.map((z) => [z, nivel])) as Record<Zona, number>
const REDUCIR = '(prefers-reduced-motion: reduce)'

interface PropsDeslizador {
  nombre: string
  valor: number
  maximo: number
  texto: string
  tipo: 'musculo' | 'aura'
  inactivo: boolean
  alCambiar: (valor: number) => void
}

function Deslizador({ nombre, valor, maximo, texto, tipo, inactivo, alCambiar }: PropsDeslizador) {
  const id = `control-${nombre.toLowerCase()}`
  return (
    <div className={`deslizador ${tipo}`}>
      <label htmlFor={id}>{nombre}</label>
      <input
        id={id}
        type="range"
        min={0}
        max={maximo}
        step={1}
        value={valor}
        disabled={inactivo}
        aria-valuetext={texto}
        style={{ '--lleno': valor / maximo } as CSSProperties}
        onChange={(e) => alCambiar(Number(e.target.value))}
      />
      <span className="valor">{texto}</span>
    </div>
  )
}

export function Demo() {
  const escenario = useRef<HTMLDivElement>(null)
  const [guerrero, setGuerrero] = useState<Guerrero | null>(null)
  const [error, setError] = useState('')
  const [niveles, setNiveles] = useState(() => todasEn(0))
  const [zona, setZona] = useState<Zona>('hombros')
  const [creciendo, setCreciendo] = useState(false)
  const [aura, setAura] = useState(50)
  const [efectos, setEfectos] = useState<NumeroDeForma>(1)
  const [rayos, setRayos] = useState(false)
  const [reducido, setReducido] = useState(() => matchMedia(REDUCIR).matches)
  const [fps, setFps] = useState(0)
  const parametros = new URLSearchParams(location.search)
  const forma = parametros.get('forma') ?? 'forma1'
  const vista = parametros.get('vista') === 'espalda' ? 'espalda' : 'frente'

  useEffect(() => {
    let vigente = true
    const creacion = Guerrero.crear(escenario.current!, {
      vista,
      fuente: async (archivo) => {
        const respuesta = await fetch(`/arte-privado/${carpetaDe(forma, vista)}/${archivo}`)
        if (!respuesta.ok) throw new Error(archivo)
        return respuesta.blob()
      },
    })
    creacion.then(
      (nuevo) => {
        if (!vigente) return
        setGuerrero(nuevo)
      },
      (e: Error) => vigente && setError(e instanceof ArteFaltante
        ? `${e.message}. Vuelve a preparar el arte de esta forma y recarga la página.` : e.message),
    )
    return () => {
      vigente = false
      setGuerrero(null)
      creacion.then((nuevo) => nuevo.destruir(), () => {})
    }
  }, [forma, vista])

  useEffect(() => guerrero?.fijarAura(aura / 100), [guerrero, aura])
  useEffect(() => guerrero?.fijarForma(efectos), [guerrero, efectos])
  useEffect(() => guerrero?.fijarRayos(rayos), [guerrero, rayos])
  useEffect(() => guerrero?.fijarMovimientoReducido(reducido), [guerrero, reducido])

  // Al final: quien lo encuentre aquí ya tiene aplicados los controles de arriba.
  useEffect(() => {
    if (guerrero && import.meta.env.DEV) window.guerrero = guerrero
  }, [guerrero])

  useEffect(() => {
    const ajuste = matchMedia(REDUCIR)
    const alCambiar = () => setReducido(ajuste.matches)
    ajuste.addEventListener('change', alCambiar)
    return () => ajuste.removeEventListener('change', alCambiar)
  }, [])

  useEffect(() => {
    if (!guerrero) return
    const reloj = setInterval(() => setFps(guerrero.fps()), 500)
    return () => clearInterval(reloj)
  }, [guerrero])

  // Mientras crece, el deslizador sigue al guerrero.
  useEffect(() => {
    if (!guerrero || !creciendo) return
    const reloj = setInterval(() => {
      const actuales = { ...todasEn(0), ...guerrero.nivelesActuales() }
      for (const z of ZONAS) actuales[z] = Math.round(actuales[z])
      setNiveles(actuales)
      if (ZONAS.every((z) => guerrero.nivelesActuales()[z] === 5)) setCreciendo(false)
    }, 100)
    return () => clearInterval(reloj)
  }, [guerrero, creciendo])

  const cambiarNivel = (nivel: number) => {
    const nuevos = { ...niveles, [zona]: nivel }
    setCreciendo(false)
    setNiveles(nuevos)
    guerrero?.fijarNiveles(nuevos)
  }

  const verCrecer = () => {
    guerrero?.fijarNiveles(todasEn(0), 0)
    guerrero?.fijarNiveles(todasEn(5), SEGUNDOS_CRECER)
    setNiveles(todasEn(0))
    setCreciendo(true)
  }

  const inactivo = !guerrero
  return (
    <main className="demo">
      <div className="escenario" ref={escenario} />
      {guerrero && <p className="fps">{fps} fps</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="panel" aria-label="Controles de prueba">
        <div className="zona">
          <label htmlFor="control-zona">Zona</label>
          <select id="control-zona" value={zona} onChange={(e) => setZona(e.target.value as Zona)}>
            {ZONAS.map((z) => <option key={z} value={z}>{NOMBRE_ZONA[z]}</option>)}
          </select>
        </div>
        <div className="zona">
          <label htmlFor="control-efectos">Efectos</label>
          <select id="control-efectos" value={efectos} onChange={(e) => setEfectos(Number(e.target.value) as NumeroDeForma)}>
            {FORMAS.map((nombre, i) => <option key={nombre} value={i + 1}>{nombre}</option>)}
          </select>
        </div>
        <Deslizador
          nombre="Nivel" tipo="musculo" valor={niveles[zona]} maximo={5} inactivo={inactivo}
          texto={`${niveles[zona]} de 5`} alCambiar={cambiarNivel}
        />
        <Deslizador
          nombre="Aura" tipo="aura" valor={aura} maximo={100} inactivo={inactivo}
          texto={`${aura} %`} alCambiar={setAura}
        />
        <div className="interruptores">
          <label>
            <input type="checkbox" checked={rayos} onChange={(e) => setRayos(e.target.checked)} />
            Rayos
          </label>
          <label>
            <input type="checkbox" checked={reducido} onChange={(e) => setReducido(e.target.checked)} />
            Movimiento reducido
          </label>
        </div>
        <button type="button" className="crecer" onClick={verCrecer} disabled={inactivo}>
          Ver crecer
        </button>
      </section>
    </main>
  )
}
