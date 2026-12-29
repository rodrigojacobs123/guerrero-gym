import { useState, type ReactNode } from 'react'
import { diaSemana, nombrarActividades, NOMBRE_ACTIVIDAD } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { puedeDeshacer, puedeMarcar } from '../reglas/asistencia'
import { sumarDias } from '../reglas/fechas'
import { ACTIVIDADES, type Actividad, type Fecha, type Marca } from '../reglas/tipos'

type Props = {
  marcas: Marca[]
  /** Hace brillar al guerrero cuando el día quedó guardado. */
  alMarcar: (accion: Promise<boolean>) => void
  /** Comparte renglón con "Marcar ayer". */
  children?: ReactNode
}

/** Un toque para abrir y otro para elegir, siempre en el mismo lugar y sin mover al guerrero. */
export function MarcarEjercicio({ marcas, alMarcar, children }: Props) {
  const { hoy, marcar, marcarHoy, cambiarActividades, deshacer } = usarGuerrero()
  const [eligiendo, setEligiendo] = useState<{ para: 'hoy' | 'ayer' | 'agregar'; el: Fecha } | null>(null)
  const ayer = sumarDias(hoy, -1)
  const deHoy = marcas.find((m) => m.fecha === hoy)
  const hechas = deHoy && (deHoy.actividades ?? ['gym'])

  // Lo de ayer deja de valer a medianoche; lo de hoy se guarda en el día en que se toque.
  const para = eligiendo && (eligiendo.el === hoy || eligiendo.para === 'hoy') ? eligiendo.para : null
  const elegir = (actividad: Actividad) => {
    setEligiendo(null)
    if (para === 'agregar') void cambiarActividades(hoy, [...hechas!, actividad])
    else alMarcar(para === 'ayer' ? marcar(ayer, actividad) : marcarHoy(actividad))
  }
  const abrir = (cual: 'hoy' | 'ayer' | 'agregar') => setEligiendo({ para: cual, el: hoy })

  if (para) {
    const pregunta = para === 'ayer' ? `¿Qué hiciste el ${diaSemana(ayer)}?` : para === 'agregar' ? '¿Qué más hiciste?' : '¿Qué hiciste?'
    return (
      <>
        <div className="actividades" role="group" aria-label={pregunta}>
          {ACTIVIDADES.filter((a) => para !== 'agregar' || !hechas!.includes(a)).map((a) => (
            <button key={a} type="button" onClick={() => elegir(a)}>{NOMBRE_ACTIVIDAD[a]}</button>
          ))}
        </div>
        <div className="ayer">
          <p>{pregunta}</p>
          <button type="button" onClick={() => setEligiendo(null)}>Cancelar</button>
        </div>
      </>
    )
  }
  return (
    <>
      {hechas ? (
        <div className="hecho">
          <p role="status">Hecho: {nombrarActividades(hechas)}</p>
          {hechas.length < ACTIVIDADES.length && <button type="button" onClick={() => abrir('agregar')}>Agregar</button>}
          <button type="button" onClick={() => void deshacer(hoy)}>Deshacer</button>
        </div>
      ) : (
        <button type="button" className="hoy" onClick={() => abrir('hoy')} disabled={!puedeMarcar(hoy, hoy, marcas)}>
          Hoy hice ejercicio
        </button>
      )}
      <div className="ayer">
        {puedeMarcar(ayer, hoy, marcas) && (
          <button type="button" onClick={() => abrir('ayer')}>Marcar ayer, {diaSemana(ayer)}</button>
        )}
        {puedeDeshacer(ayer, hoy, marcas) && (
          <button type="button" onClick={() => void deshacer(ayer)}>Quitar ayer, {diaSemana(ayer)}</button>
        )}
        {children}
      </div>
    </>
  )
}
