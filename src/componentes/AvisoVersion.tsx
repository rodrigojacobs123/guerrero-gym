import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import './AvisoVersion.css'

/** Registra lo que hace funcionar la app sin señal y avisa cuando hay una versión nueva. Nunca recarga sola. */
export function AvisoVersion() {
  const [registro, setRegistro] = useState<ServiceWorkerRegistration>()
  const { needRefresh: [hayNueva], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_, nuevo) => setRegistro(nuevo) })

  // Una app instalada casi nunca se recarga: se busca versión nueva cada vez que vuelve a primer plano.
  useEffect(() => {
    if (!registro) return
    const buscar = () => void (document.visibilityState === 'visible' && registro.update().catch(() => {}))
    document.addEventListener('visibilitychange', buscar)
    return () => document.removeEventListener('visibilitychange', buscar)
  }, [registro])

  if (!hayNueva) return null
  return (
    <div className="version" role="status">
      <p>Hay una versión nueva.</p>
      <button type="button" onClick={() => void updateServiceWorker()}>Actualizar</button>
    </div>
  )
}
