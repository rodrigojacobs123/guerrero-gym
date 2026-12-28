import { Icono } from './Iconos'
import './BarraInferior.css'

export const PESTANAS = { inicio: 'Inicio', calendario: 'Calendario', records: 'Récords', subir: 'Subir' } as const
export type Pestana = keyof typeof PESTANAS

export const BarraInferior = ({ actual, alCambiar }: { actual: Pestana | null; alCambiar: (p: Pestana) => void }) => (
  <nav className="barra" aria-label="Pantallas">
    {(Object.entries(PESTANAS) as [Pestana, string][]).map(([clave, nombre]) => (
      <button key={clave} type="button" aria-current={actual === clave ? 'page' : undefined} onClick={() => alCambiar(clave)}>
        <Icono nombre={clave} />
        {nombre}
      </button>
    ))}
  </nav>
)
