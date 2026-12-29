import { useState, type FormEvent } from 'react'
import { conUnidad } from '../app/textos'
import { leerCantidad } from '../datos/habitos'

type Props = {
  unidad?: string
  /** Lo que ya había al terminar ese día: el total no baja de ahí. */
  minimo: number
  alGuardar: (calcular: (previo: number) => number) => Promise<boolean>
  alCerrar: () => void
}

export function AnotarCantidad({ unidad, minimo, alGuardar, alCerrar }: Props) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')

  const guardar = async (calcular: (previo: number) => number) => {
    if (await alGuardar(calcular)) alCerrar()
  }
  const sumar = (e: FormEvent) => {
    e.preventDefault()
    const cantidad = leerCantidad(texto)
    if (cantidad === null) return setError('Escribe un número, como 2 o 1,5.')
    void guardar((previo) => previo + cantidad)
  }
  const cambiar = () => {
    const total = /^0+([.,]0+)?$/.test(texto.trim()) ? 0 : leerCantidad(texto)
    if (total === null) return setError('Escribe un número, como 2 o 1,5.')
    if (total < minimo) return setError(`Ayer ya tenías ${conUnidad(minimo, unidad)}: solo puedes sumarle.`)
    void guardar(() => total)
  }

  return (
    <form className="anotar" onSubmit={sumar} noValidate>
      <label>
        Cuánto{unidad && ` (${unidad})`}
        <input type="text" inputMode="decimal" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="principal">Sumar</button>
      <button type="button" className="secundario" onClick={cambiar}>Cambiar total</button>
      <button type="button" className="secundario" onClick={alCerrar}>Cancelar</button>
    </form>
  )
}
