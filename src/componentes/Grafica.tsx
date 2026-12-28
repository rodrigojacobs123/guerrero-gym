import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { diaCorto, fechaLarga } from '../app/textos'
import type { Punto } from '../datos/series'
import './Grafica.css'

const ANCHO = 353
const ALTO = 190
const ORILLA = { izquierda: 44, derecha: 12, arriba: 12, abajo: 26 }

export type Linea = { valor: number; texto: string }
type Props = {
  nombre: string
  puntos: Punto[]
  /** Cómo se escribe un valor: "85.5 kg". */
  formato: (valor: number) => string
  /** Líneas horizontales con su nombre. Si faltan, se eligen números redondos. */
  lineas?: Linea[]
}

/** Entre 3 y 5 números redondos que abarcan los datos. */
function lineasRedondas(minimo: number, maximo: number): Linea[] {
  const crudo = Math.max(maximo - minimo, 1) / 3
  const base = 10 ** Math.floor(Math.log10(crudo))
  const paso = Math.max(1, [1, 2, 5, 10].map((n) => n * base).find((n) => n >= crudo)!)
  const lineas: Linea[] = []
  for (let v = Math.floor(minimo / paso) * paso; ; v += paso) {
    lineas.push({ valor: v, texto: String(v) })
    if (v >= maximo) return lineas
  }
}

const dia = (p: Punto) => Date.parse(p.fecha)

/** Una sola serie en el tiempo. Tocar, arrastrar o usar las flechas lee cada punto. */
export function Grafica({ nombre, puntos, formato, lineas: fijas }: Props) {
  const [elegido, setElegido] = useState(puntos.length - 1)
  const indice = Math.min(elegido, puntos.length - 1)
  const actual = puntos[indice]
  const valores = puntos.map((p) => p.valor)
  const lineas = fijas ?? lineasRedondas(Math.min(...valores), Math.max(...valores))
  const [piso, techo] = [lineas[0].valor, lineas.at(-1)!.valor]
  const [inicio, fin] = [dia(puntos[0]), dia(puntos.at(-1)!)]

  const derecha = ANCHO - ORILLA.derecha
  const base = ALTO - ORILLA.abajo
  const x = (p: Punto) => fin === inicio ? (ORILLA.izquierda + derecha) / 2
    : ORILLA.izquierda + 6 + ((dia(p) - inicio) / (fin - inicio)) * (derecha - ORILLA.izquierda - 6)
  const y = (valor: number) => base - ((valor - piso) / (techo - piso)) * (base - ORILLA.arriba)

  const alTocar = (e: PointerEvent<HTMLDivElement>) => {
    const caja = e.currentTarget.getBoundingClientRect()
    const tocado = ((e.clientX - caja.left) / caja.width) * ANCHO
    const distancias = puntos.map((p) => Math.abs(x(p) - tocado))
    setElegido(distancias.indexOf(Math.min(...distancias)))
  }
  const alTeclear = (e: KeyboardEvent) => {
    const destino = { ArrowLeft: indice - 1, ArrowDown: indice - 1, ArrowRight: indice + 1, ArrowUp: indice + 1, Home: 0, End: puntos.length - 1 }[e.key]
    if (destino === undefined) return
    e.preventDefault()
    setElegido(Math.min(Math.max(destino, 0), puntos.length - 1))
  }

  return (
    <div className="grafica">
      <p className="lectura" data-testid="lectura">
        <strong>{formato(actual.valor)}</strong> <span>{fechaLarga(actual.fecha)}</span>
      </p>
      <div role="slider" tabIndex={0} aria-label={nombre} aria-valuemin={1} aria-valuemax={puntos.length} aria-valuenow={indice + 1}
        aria-valuetext={`${formato(actual.valor)}, ${fechaLarga(actual.fecha)}`}
        onPointerDown={alTocar} onPointerMove={alTocar} onKeyDown={alTeclear}>
        <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true">
          {lineas.map(({ valor, texto }) => (
            <g key={valor}>
              <line className="guia" x1={ORILLA.izquierda} x2={derecha} y1={y(valor)} y2={y(valor)} />
              <text x={ORILLA.izquierda - 8} y={y(valor) + 4.5} textAnchor="end">{texto}</text>
            </g>
          ))}
          {puntos.length > 1 && <line className="mira" x1={x(actual)} x2={x(actual)} y1={ORILLA.arriba} y2={base} />}
          <polyline points={puntos.map((p) => `${x(p)},${y(p.valor)}`).join(' ')} />
          {puntos.length <= 20 && puntos.map((p) => <circle key={p.fecha} cx={x(p)} cy={y(p.valor)} r="4" />)}
          <circle className="elegido" cx={x(actual)} cy={y(actual.valor)} r="6.5" />
          {fin === inicio
            ? <text x={x(actual)} y={ALTO - 6} textAnchor="middle">{diaCorto(actual.fecha)}</text>
            : <>
                <text x={ORILLA.izquierda} y={ALTO - 6}>{diaCorto(puntos[0].fecha)}</text>
                <text x={derecha} y={ALTO - 6} textAnchor="end">{diaCorto(puntos.at(-1)!.fecha)}</text>
              </>}
        </svg>
      </div>
      {puntos.length === 1 && <p className="tenue">Con otra sesión verás tu avance.</p>}
      <details>
        <summary>Ver como tabla</summary>
        <table>
          <tbody>
            {[...puntos].reverse().map((p) => (
              <tr key={p.fecha}><th scope="row">{fechaLarga(p.fecha)}</th><td>{formato(p.valor)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}
