import { useState } from 'react'
import { AvisoVersion } from '../componentes/AvisoVersion'
import { BarraInferior, type Pestana } from '../componentes/BarraInferior'
import { Cinematica } from '../componentes/Cinematica'
import { faltaInstalar, GuiaInstalar } from '../componentes/GuiaInstalar'
import type { NumeroDeForma } from '../guerrero/formas'
import { Ajustes } from '../pantallas/Ajustes'
import { Calendario } from '../pantallas/Calendario'
import { Inicio } from '../pantallas/Inicio'
import '../pantallas/Pantalla.css'
import { Records } from '../pantallas/Records'
import { Subir } from '../pantallas/Subir'
import './App.css'
import { formaVisible } from './cinematica'
import { usarArte } from './usarArte'
import { ContextoGuerrero, iniciarGuerrero, nivelesVisibles, type AppGuerrero } from './usarGuerrero'

type Pantalla = Pestana | 'ajustes'

export function App() {
  const { app, error } = iniciarGuerrero()
  const [conGuia, setConGuia] = useState(faltaInstalar)
  if (conGuia) return <GuiaInstalar alSeguir={() => setConGuia(false)} />
  if (error) return <p className="falla" role="alert">{error}</p>
  return app && <Principal app={app} />
}

function Principal({ app }: { app: AppGuerrero }) {
  const [pantalla, setPantalla] = useState<Pantalla>('inicio')
  const arte = usarArte(app)
  const [repetida, setRepetida] = useState<number | null>(null)
  // La nueva solo aparece en Inicio: no interrumpe a quien está subiendo su Excel.
  const forma = repetida ?? (pantalla === 'inicio' ? arte.pendiente : null)
  const anterior = forma && formaVisible(repetida ? forma - 1 : arte.vista, arte.conArte)
  const desde = anterior && arte.frenteDe(anterior)
  const hacia = forma && arte.frenteDe(forma)
  const enEscena = Boolean(desde && hacia)

  const cerrar = () => {
    if (repetida) return setRepetida(null)
    arte.alVer(forma!)
  }
  const fallar = () => {
    setRepetida(null)
    arte.posponer()
  }

  return (
    <ContextoGuerrero value={app}>
      <main className="app" inert={enEscena}>
        {/* Inicio sigue montado detrás de las demás: volver a crear al guerrero tarda y gasta memoria. */}
        <div className="escritorio">
          <Inicio activa={pantalla === 'inicio' && !enEscena} arte={arte} irA={setPantalla} />
          {pantalla === 'calendario' && <Calendario />}
          {pantalla === 'records' && <Records irASubir={() => setPantalla('subir')} />}
          {pantalla === 'subir' && <Subir irAAjustes={() => setPantalla('ajustes')} />}
          {pantalla === 'ajustes' && <Ajustes arte={arte} alVerEvolucion={setRepetida} />}
        </div>
        {app.fallo && <p className="fallo" role="alert">{app.fallo}</p>}
        <AvisoVersion />
        <BarraInferior actual={pantalla === 'ajustes' ? null : pantalla} alCambiar={setPantalla} />
      </main>
      {desde && hacia && (
        <Cinematica key={forma} desde={{ forma: anterior as NumeroDeForma, fuente: desde }} hacia={{ forma: forma as NumeroDeForma, fuente: hacia }}
          niveles={nivelesVisibles(app.estado)} aura={app.estado.aura} alTerminar={cerrar} alFallar={fallar} />
      )}
    </ContextoGuerrero>
  )
}
