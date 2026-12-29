import { Icono } from './Iconos'
import './BarraInferior.css'

export const PESTANAS = { inicio: 'Inicio', habitos: 'Hábitos', calendario: 'Calendario', records: 'Récords', subir: 'Subir' } as const
export type Pestana = keyof typeof PESTANAS

export const BarraInferior = ({ actual, alCambiar, apagadas = [] }: { actual: Pestana | null; alCambiar: (p: Pestana) => void; apagadas?: Pestana[] }) => (
  <nav className="barra" aria-label="Pantallas">
    {(Object.entries(PESTANAS) as [Pestana, string][]).map(([clave, nombre]) => (
      <button key={clave} type="button" aria-current={actual === clave ? 'page' : undefined} disabled={apagadas.includes(clave)} onClick={() => alCambiar(clave)}>
        <Icono nombre={clave} />
        {nombre}
      </button>
    ))}
  </nav>
)
