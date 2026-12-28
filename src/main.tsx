import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './estilos.css'
import { Demo } from './fase0/Demo'

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
)
