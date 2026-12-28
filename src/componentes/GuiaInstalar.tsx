import { Icono } from './Iconos'
import './GuiaInstalar.css'

/** En iPhone, Safari y la app instalada guardan sus datos por separado: conviene instalar antes de empezar. */
export const faltaInstalar = () =>
  /iPhone|iPod/.test(navigator.userAgent)
  && !(navigator as { standalone?: boolean }).standalone
  && !matchMedia('(display-mode: standalone)').matches

export const GuiaInstalar = ({ alSeguir }: { alSeguir: () => void }) => (
  <main className="pantalla guia-instalar">
    <h1>Instala la app</h1>
    <p>Así abre a pantalla completa, funciona sin señal y tus datos quedan en un solo lugar.</p>
    <ol>
      <li><Icono nombre="compartir" /><span>Toca Compartir en Safari. Si no lo ves, está dentro del botón de los tres puntos.</span></li>
      <li><Icono nombre="agregar" /><span>Baja en la lista y elige <strong>Agregar a inicio</strong>.</span></li>
      <li><Icono nombre="inicio" /><span>Cierra Safari y abre Guerrero desde su icono.</span></li>
    </ol>
    <button type="button" className="secundario" onClick={alSeguir}>Usarla en Safari</button>
    <p className="tenue">Lo que marques en Safari no aparece en la app instalada hasta que conectes tu repositorio en las dos.</p>
  </main>
)
