import { useState } from 'react'
import { Cinematica } from '../componentes/Cinematica'
import type { NumeroDeForma } from '../guerrero/formas'
import { formaVisible } from './cinematica'
import type { ArteDeFormas } from './usarArte'
import { nivelesVisibles, type AppGuerrero } from './usarGuerrero'

/** La cinemática que toca enseñar. La nueva solo aparece en Inicio: no interrumpe a quien está subiendo su Excel. */
export function usarEvolucion(app: AppGuerrero, arte: ArteDeFormas, enInicio: boolean) {
  const [repetida, setRepetida] = useState<number | null>(null)
  const forma = repetida ?? (enInicio ? arte.pendiente : null)
  const anterior = forma && formaVisible(repetida ? forma - 1 : arte.vista, arte.conArte)
  const desde = anterior && arte.frenteDe(anterior)
  const hacia = forma && arte.frenteDe(forma)

  const cerrar = () => {
    setRepetida(null)
    arte.alVer(forma!)
  }
  const fallar = () => {
    setRepetida(null)
    arte.posponer()
  }

  return {
    repetir: setRepetida,
    enEscena: Boolean(desde && hacia),
    escena: desde && hacia && (
      <Cinematica key={forma} desde={{ forma: anterior as NumeroDeForma, fuente: desde }} hacia={{ forma: forma as NumeroDeForma, fuente: hacia }}
        niveles={nivelesVisibles(app.estado)} aura={app.estado.aura} alTerminar={cerrar} alFallar={fallar} />
    ),
  }
}
