import { lazy, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './estilos.css'

// La prueba de la fase 0 sigue disponible solo en desarrollo, en /?forma=forma1.
const enPrueba = import.meta.env.DEV && new URLSearchParams(location.search).has('forma')
const Demo = import.meta.env.DEV ? lazy(() => import('./fase0/Demo').then((m) => ({ default: m.Demo }))) : null

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>{enPrueba && Demo ? <Demo /> : <App />}</StrictMode>,
)
