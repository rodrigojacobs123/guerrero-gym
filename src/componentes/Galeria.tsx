import { FORMAS, plural } from '../app/textos'
import { REGLAS } from '../reglas/config'

type Props = {
  alcanzada: number
  /** Las que ya se pueden ver. */
  listas: number[]
  alVer: (forma: number) => void
}

/** Las evoluciones ya alcanzadas, para volver a verlas. */
export function Galeria({ alcanzada, listas, alVer }: Props) {
  const formas = Array.from({ length: alcanzada - 1 }, (_, i) => i + 2)
  return (
    <>
      <h2>Evoluciones</h2>
      {formas.length === 0 && (
        <p className="tenue">
          Aquí podrás repetir cada evolución. La primera, {FORMAS[1]}, llega con {plural(REGLAS.umbralesForma[1], 'punto', 'puntos')}.
        </p>
      )}
      {formas.length > 0 && (
        <ul className="evoluciones">
          {formas.map((forma) => {
            const lista = listas.includes(forma)
            return (
              <li key={forma}>
                <button type="button" className="secundario" disabled={!lista} onClick={() => alVer(forma)}
                  aria-label={`Ver evolución a ${FORMAS[forma - 1]}${lista ? '' : ', falta descargarla'}`}>
                  {FORMAS[forma - 1]}
                  <span>{lista ? `Forma ${forma}` : 'Falta descargarla'}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
