import { useEffect, useState } from 'react'
import { AvisoVersion } from '../componentes/AvisoVersion'
import { BarraInferior, type Pestana } from '../componentes/BarraInferior'
import { faltaInstalar, GuiaInstalar } from '../componentes/GuiaInstalar'
import { Simulacion } from '../componentes/Simulacion'
import { Ajustes } from '../pantallas/Ajustes'
import { Calendario } from '../pantallas/Calendario'
import { Habitos } from '../pantallas/Habitos'
import { Inicio } from '../pantallas/Inicio'
import '../pantallas/Pantalla.css'
import { Records } from '../pantallas/Records'
import { Subir } from '../pantallas/Subir'
import './App.css'
import { usarArte } from './usarArte'
import { usarAvisos } from './usarAvisos'
import { usarEvolucion } from './usarEvolucion'
import { ContextoGuerrero, iniciarGuerrero, type AppGuerrero } from './usarGuerrero'

type Pantalla = Pestana | 'ajustes'

/** Los recordatorios abren la app en la pantalla que toca. */
const pantallaPedida = (): Pantalla => new URLSearchParams(location.search).get('ir') === 'subir' ? 'subir' : 'inicio'

export function App() {
  const { app, error } = iniciarGuerrero()
  const [conGuia, setConGuia] = useState(faltaInstalar)
  const [simulando, setSimulando] = useState(false)
  if (conGuia) return <GuiaInstalar alSeguir={() => setConGuia(false)} />
  if (error) return <p className="falla" role="alert">{error}</p>
  if (app && simulando) return <Simulacion real={app} alSalir={() => setSimulando(false)} />
  return app && <Principal app={app} alInstalar={() => setConGuia(true)} alSimular={() => setSimulando(true)} />
}

function Principal({ app, alInstalar, alSimular }: { app: AppGuerrero; alInstalar: () => void; alSimular: () => void }) {
  const [pantalla, setPantalla] = useState(pantallaPedida)
  const arte = usarArte(app)
  const avisos = usarAvisos(app)
  const { repetir, enEscena, escena } = usarEvolucion(app, arte, pantalla === 'inicio')

  // Se limpia la dirección: al recargar, la app abre en Inicio.
  useEffect(() => {
    if (new URLSearchParams(location.search).has('ir')) history.replaceState(null, '', location.pathname)
  }, [])

  return (
    <ContextoGuerrero value={app}>
      <main className="app" inert={enEscena}>
        {/* Inicio sigue montado detrás de las demás: volver a crear al guerrero tarda y gasta memoria. */}
        <div className="escritorio">
          <Inicio activa={pantalla === 'inicio' && !enEscena} arte={arte} recordatoriosCaidos={avisos.caidos} irA={setPantalla} />
          {pantalla === 'habitos' && <Habitos />}
          {pantalla === 'calendario' && <Calendario />}
          {pantalla === 'records' && <Records irASubir={() => setPantalla('subir')} />}
          {pantalla === 'subir' && <Subir irAAjustes={() => setPantalla('ajustes')} />}
          {pantalla === 'ajustes' && <Ajustes arte={arte} alVerEvolucion={repetir} avisos={avisos} alInstalar={alInstalar} alSimular={alSimular} />}
        </div>
        {app.fallo && <p className="fallo" role="alert">{app.fallo}</p>}
        <AvisoVersion />
        <BarraInferior actual={pantalla === 'ajustes' ? null : pantalla} alCambiar={setPantalla} />
      </main>
      {escena}
    </ContextoGuerrero>
  )
}
