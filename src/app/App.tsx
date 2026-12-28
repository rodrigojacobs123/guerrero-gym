import { useState } from 'react'
import { BarraInferior, type Pestana } from '../componentes/BarraInferior'
import { Ajustes } from '../pantallas/Ajustes'
import { Calendario } from '../pantallas/Calendario'
import { Inicio } from '../pantallas/Inicio'
import '../pantallas/Pantalla.css'
import { Records } from '../pantallas/Records'
import { Subir } from '../pantallas/Subir'
import './App.css'
import { ContextoGuerrero, iniciarGuerrero } from './usarGuerrero'

type Pantalla = Pestana | 'ajustes'

export function App() {
  const { app, error } = iniciarGuerrero()
  const [pantalla, setPantalla] = useState<Pantalla>('inicio')
  if (error) return <p className="falla" role="alert">{error}</p>
  if (!app) return null
  return (
    <ContextoGuerrero value={app}>
      <main className="app">
        {/* Inicio sigue montado detrás de las demás: volver a crear al guerrero tarda y gasta memoria. */}
        <div className="escritorio">
          <Inicio activa={pantalla === 'inicio'} irA={setPantalla} />
          {pantalla === 'calendario' && <Calendario />}
          {pantalla === 'records' && <Records irASubir={() => setPantalla('subir')} />}
          {pantalla === 'subir' && <Subir />}
          {pantalla === 'ajustes' && <Ajustes />}
        </div>
        <BarraInferior actual={pantalla === 'ajustes' ? null : pantalla} alCambiar={setPantalla} />
      </main>
    </ContextoGuerrero>
  )
}
