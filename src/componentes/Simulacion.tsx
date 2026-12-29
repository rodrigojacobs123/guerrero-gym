import { useState } from 'react'
import { usarArte } from '../app/usarArte'
import { usarEvolucion } from '../app/usarEvolucion'
import { ContextoGuerrero, type AppGuerrero } from '../app/usarGuerrero'
import { Calendario } from '../pantallas/Calendario'
import { Inicio } from '../pantallas/Inicio'
import { Records } from '../pantallas/Records'
import { usarSimulacion } from '../simulacion/usarSimulacion'
import { BarraInferior, type Pestana } from './BarraInferior'
import './Simulacion.css'

/** Las pantallas de siempre con un año inventado. Reemplaza a la app real mientras está abierta: así solo hay un guerrero en memoria. */
export function Simulacion({ real, alSalir }: { real: AppGuerrero; alSalir: () => void }) {
  const { app, semana, cumplir, fallar, siguiente } = usarSimulacion(real)
  const [pantalla, setPantalla] = useState<Pestana>('inicio')
  const arte = usarArte(app)
  const { enEscena, escena } = usarEvolucion(app, arte, pantalla === 'inicio')
  const evolucionar = () => {
    setPantalla('inicio')
    siguiente?.()
  }
  return (
    <ContextoGuerrero value={app}>
      <main className="app" inert={enEscena}>
        <div className="escritorio">
          <Inicio activa={pantalla === 'inicio' && !enEscena} arte={arte} />
          {pantalla === 'calendario' && <Calendario key={app.hoy} soloVer />}
          {pantalla === 'records' && <Records />}
        </div>
        <section className="simulacion" aria-label="Simulación">
          <p><strong>Simulación</strong> <span role="status">Semana {semana}</span></p>
          <button type="button" className="salir" onClick={alSalir}>Salir</button>
          <button type="button" className="secundario" onClick={cumplir}>Cumplir semana</button>
          <button type="button" className="secundario" onClick={fallar}>Fallar semana</button>
          <button type="button" className="secundario" disabled={!siguiente} onClick={evolucionar}>Siguiente forma</button>
        </section>
        <BarraInferior actual={pantalla} alCambiar={setPantalla} apagadas={['habitos', 'subir']} />
      </main>
      {escena}
    </ContextoGuerrero>
  )
}
