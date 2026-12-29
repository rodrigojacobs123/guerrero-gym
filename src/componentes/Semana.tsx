import { fechaLarga } from '../app/textos'
import { REGLAS } from '../reglas/config'
import { sumarDias } from '../reglas/fechas'
import type { Fecha } from '../reglas/tipos'
import './Semana.css'

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** La semana como una carga de energía: un segmento por día. */
export function Semana({ lunes, hoy, marcados, meta = REGLAS.metaDias }: { lunes: Fecha; hoy: Fecha; marcados: Set<Fecha>; meta?: number }) {
  const fechas = LETRAS.map((_, i) => sumarDias(lunes, i))
  const dias = fechas.filter((f) => marcados.has(f)).length
  return (
    <div className="semana" data-completa={dias >= meta || undefined}>
      <ol>
        {fechas.map((fecha, i) => {
          const situacion = marcados.has(fecha) ? 'marcado' : fecha === hoy ? 'hoy, sin marcar' : fecha < hoy ? 'sin marcar' : 'por venir'
          return (
            <li key={fecha} aria-label={`${fechaLarga(fecha)}, ${situacion}`} aria-current={fecha === hoy ? 'date' : undefined}
              data-marcado={marcados.has(fecha) || undefined} data-pasado={fecha < hoy || undefined}>
              <i />
              {LETRAS[i]}
            </li>
          )
        })}
      </ol>
      <p aria-label={`${dias} de ${meta} días`}>{dias}/{meta}</p>
    </div>
  )
}
