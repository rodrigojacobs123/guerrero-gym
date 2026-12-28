import { useMemo, useState } from 'react'
import { diaYMes, fechaLarga, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { aDatos, confirmarDiasPrevios } from '../datos/acciones'
import { diasSinMarcar } from '../excel/fusionar'
import { REGLAS } from '../reglas/config'
import { sumarDias } from '../reglas/fechas'
import type { Fecha } from '../reglas/tipos'
import './DiasPrevios.css'

/** Una sola vez, al estrenar la app: los días de gym desde el inicio, propuestos por el Excel. Se corrige solo ese día. */
export function DiasPrevios({ alConfirmar }: { alConfirmar: () => void }) {
  const { guardado, hoy, aplicar } = usarGuerrero()
  const { marcas, historial } = useMemo(() => aDatos(guardado), [guardado])
  const conBoton = new Set(marcas.filter((m) => m.origen === 'boton').map((m) => m.fecha))
  const [elegidos, setElegidos] = useState(() => new Set(guardado.cargaInicial
    ? marcas.filter((m) => m.origen === 'inicial').map((m) => m.fecha)
    : diasSinMarcar(historial, marcas).filter((f) => f <= hoy)))
  const [seguro, setSeguro] = useState(false)

  const semanas: Fecha[] = []
  for (let lunes = REGLAS.inicio; lunes <= hoy; lunes = sumarDias(lunes, 7)) semanas.push(lunes)

  const cambiar = (fecha: Fecha) => {
    setSeguro(false)
    setElegidos((previos) => {
      const nuevos = new Set(previos)
      if (!nuevos.delete(fecha)) nuevos.add(fecha)
      return nuevos
    })
  }
  const confirmar = async () => {
    if (!elegidos.size && !seguro) return setSeguro(true)
    if (await aplicar((g) => confirmarDiasPrevios(g, [...elegidos], new Date()))) alConfirmar()
  }

  return (
    <div className="previos">
      <h2>¿Qué días fuiste al gym?</h2>
      <p>Propongo los días con entrenamiento en tu Excel. Toca los que quieras quitar o agregar. Solo hoy puedes corregirlo: después solo cuenta el botón.</p>
      {semanas.map((lunes) => (
        <div key={lunes} className="previos-semana">
          <p>Semana del {diaYMes(lunes)}</p>
          <div>
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((letra, i) => {
              const fecha = sumarDias(lunes, i)
              return (
                <button key={fecha} type="button" aria-label={fechaLarga(fecha)} aria-pressed={conBoton.has(fecha) || elegidos.has(fecha)}
                  disabled={fecha > hoy || conBoton.has(fecha)} onClick={() => cambiar(fecha)}>
                  <span>{letra}<br />{Number(fecha.slice(8))}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <button type="button" className="principal" onClick={() => void confirmar()}>
        {seguro ? 'Sí, no fui ningún día' : `Confirmar ${plural(elegidos.size, 'día', 'días')}`}
      </button>
    </div>
  )
}
