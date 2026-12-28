import { useEffect, useRef, useState } from 'react'
import { Guerrero } from '../guerrero/Guerrero'

export function Demo() {
  const escenario = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const forma = new URLSearchParams(location.search).get('forma') ?? 'forma1'

  useEffect(() => {
    let vigente = true
    const creacion = Guerrero.crear(escenario.current!, `/arte-privado/${forma}`)
    creacion.then(
      (guerrero) => {
        if (vigente) window.guerrero = guerrero
      },
      (e: Error) => vigente && setError(e.message),
    )
    return () => {
      vigente = false
      creacion.then((guerrero) => guerrero.destruir(), () => {})
    }
  }, [forma])

  return (
    <main className="demo">
      <div className="escenario" ref={escenario} />
      {error && <p role="alert">{error}</p>}
    </main>
  )
}
