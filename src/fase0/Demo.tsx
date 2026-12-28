import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArteFaltante, Guerrero } from '../guerrero/Guerrero'
import './demo.css'

const SEGUNDOS_CRECER = 6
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
  const [niveles, setNiveles] = useState({ hombros: 0, espalda: 0 })
  const [creciendo, setCreciendo] = useState(false)
  const [aura, setAura] = useState(50)
  const [rayos, setRayos] = useState(false)
  const [reducido, setReducido] = useState(() => matchMedia(REDUCIR).matches)
  const [fps, setFps] = useState(0)
  const forma = new URLSearchParams(location.search).get('forma') ?? 'forma1'

  useEffect(() => {
    let vigente = true
    const creacion = Guerrero.crear(escenario.current!, (archivo) => `/arte-privado/${forma}/${archivo}`)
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
  }, [forma])

  useEffect(() => guerrero?.fijarAura(aura / 100), [guerrero, aura])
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

  // Mientras crece, los deslizadores siguen al guerrero.
  useEffect(() => {
    if (!guerrero || !creciendo) return
    const reloj = setInterval(() => {
      const { hombros = 0, espalda = 0 } = guerrero.nivelesActuales()
      setNiveles({ hombros: Math.round(hombros), espalda: Math.round(espalda) })
      if (hombros === 5 && espalda === 5) setCreciendo(false)
    }, 100)
    return () => clearInterval(reloj)
  }, [guerrero, creciendo])

  const cambiarNivel = (zona: 'hombros' | 'espalda', nivel: number) => {
    const nuevos = { ...niveles, [zona]: nivel }
    setCreciendo(false)
    setNiveles(nuevos)
    guerrero?.fijarNiveles(nuevos)
  }

  const verCrecer = () => {
    guerrero?.fijarNiveles({ hombros: 0, espalda: 0 }, 0)
    guerrero?.fijarNiveles({ hombros: 5, espalda: 5 }, SEGUNDOS_CRECER)
    setNiveles({ hombros: 0, espalda: 0 })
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
        <Deslizador
          nombre="Hombros" tipo="musculo" valor={niveles.hombros} maximo={5} inactivo={inactivo}
          texto={`${niveles.hombros} de 5`} alCambiar={(n) => cambiarNivel('hombros', n)}
        />
        <Deslizador
          nombre="Espalda" tipo="musculo" valor={niveles.espalda} maximo={5} inactivo={inactivo}
          texto={`${niveles.espalda} de 5`} alCambiar={(n) => cambiarNivel('espalda', n)}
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
