import { useId } from 'react'
import { NOMBRE_ZONA } from '../app/textos'
import { ZONAS, type Zona } from '../reglas/tipos'
import './ElegirZona.css'

const SIN_ZONA = 'ninguna'
type Props = { ejercicio: string; valor: Zona | null | undefined; alElegir: (zona: Zona | null) => void }

/** undefined es "aún no elige"; null es pierna, abdomen u otro. */
export function ElegirZona({ ejercicio, valor, alElegir }: Props) {
  const id = useId()
  return (
    <div className="elegir-zona">
      <label htmlFor={id}>{ejercicio}</label>
      <select id={id} value={valor === null ? SIN_ZONA : valor ?? ''} onChange={(e) => alElegir(e.target.value === SIN_ZONA ? null : e.target.value as Zona)}>
        <option value="" disabled>Elige zona</option>
        {ZONAS.map((z) => <option key={z} value={z}>{NOMBRE_ZONA[z]}</option>)}
        <option value={SIN_ZONA}>Pierna, abdomen u otro (sin zona)</option>
      </select>
    </div>
  )
}
