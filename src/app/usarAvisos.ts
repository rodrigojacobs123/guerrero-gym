import { useCallback, useEffect, useRef, useState } from 'react'
import { LLAVE_PUBLICA } from '../avisos/llave'
import { situacion, type EnRepo, type Situacion } from '../avisos/situacion'
import { faltaInstalar } from '../componentes/GuiaInstalar'
import { guardarSuscripcion, leerAvisos } from '../datos/avisos'
import { crearRepo, ErrorDeGitHub } from '../datos/github'
import type { AppGuerrero } from './usarGuerrero'

// iOS 18.4 o posterior, con la app instalada. No se usa el del service worker:
// donde solo existe ese, el sistema no muestra los avisos declarativos sin código propio.
const administrador = () => (window as { pushManager?: PushManager }).pushManager

const enBytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

type Visto = { confirmada: string | null; local: PushSubscription | null; permiso: NotificationPermission; enRepo: EnRepo | null }

export type Recordatorios = {
  /** null mientras se averigua, o si esta versión todavía no los tiene. */
  situacion: Situacion | null
  /** Estaban activados y dejaron de llegar sin que la persona lo pidiera. */
  caidos: boolean
  ocupado: boolean
  error: string
  activar(): Promise<void>
  desactivar(): Promise<void>
}

export function usarAvisos({ almacen, sincro: { fase } }: AppGuerrero): Recordatorios {
  const [visto, setVisto] = useState<Visto | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const turno = useRef(0)

  const revisar = useCallback(async () => {
    if (!LLAVE_PUBLICA) return
    const mio = ++turno.current
    const poner = (nuevo: Visto) => mio === turno.current && setVisto(nuevo)
    const confirmada = await almacen.leerAvisosActivos()
    const local = await administrador()?.getSubscription().catch(() => null) ?? null
    const permiso = typeof Notification === 'undefined' ? 'default' : Notification.permission
    const token = confirmada ? await almacen.leerToken() : null
    const enRepo = token ? await leerAvisos(crearRepo(token)).catch(() => null) : null
    poner({ confirmada, local, permiso, enRepo })
  }, [almacen])

  useEffect(() => {
    void revisar()
    const alVolver = () => void (document.visibilityState === 'visible' && revisar())
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [revisar])

  const enUso = async (tarea: () => Promise<string>) => {
    setOcupado(true)
    setError('')
    setError(await tarea())
    await revisar()
    setOcupado(false)
  }

  const explicar = (e: unknown, sinSenal: string) =>
    !(e instanceof ErrorDeGitHub) ? 'No pude guardar el cambio en este teléfono. Inténtalo otra vez.'
      : e.problema === 'sin señal' ? sinSenal : e.message

  const activar = () => enUso(async () => {
    let nueva: PushSubscription
    try {
      // Sin una anterior no se espera nada antes de pedirla: iOS exige que el permiso salga del toque.
      if (visto?.local) await visto.local.unsubscribe()
      nueva = await administrador()!.subscribe({ userVisibleOnly: true, applicationServerKey: enBytes(LLAVE_PUBLICA) })
    } catch (e) {
      const sinPermiso = e instanceof DOMException && e.name === 'NotAllowedError'
      if (sinPermiso) return Notification.permission === 'denied' ? '' : 'Sin tu permiso no puedo mandarte avisos.'
      return 'Tu iPhone no pudo activarlos. Revisa tu conexión e inténtalo otra vez.'
    }
    try {
      const token = await almacen.leerToken()
      if (!token) throw new ErrorDeGitHub('token')
      const { p256dh, auth } = nueva.toJSON().keys!
      await guardarSuscripcion(crearRepo(token), { endpoint: nueva.endpoint, keys: { p256dh, auth } }, new Date())
      await almacen.guardarAvisosActivos(nueva.endpoint)
      return ''
    } catch (e) {
      await nueva.unsubscribe().catch(() => {}) // si no quedó en el repo, no llegaría nada
      return explicar(e, 'Sin señal: no pude activarlos. Inténtalo con internet.')
    }
  })

  const desactivar = () => enUso(async () => {
    try {
      const token = await almacen.leerToken()
      if (!token) return 'Conecta tu repositorio para desactivarlos.'
      await guardarSuscripcion(crearRepo(token), null, new Date())
      await almacen.guardarAvisosActivos(null)
      await visto?.local?.unsubscribe().catch(() => {})
      return ''
    } catch (e) {
      return explicar(e, 'Sin señal: no pude desactivarlos. Inténtalo con internet.')
    }
  })

  const actual = visto && situacion({
    ...visto, local: visto.local?.endpoint ?? null,
    sinInstalar: faltaInstalar(), compatible: Boolean(administrador()), conToken: fase !== 'sin token',
  })
  return {
    situacion: actual, ocupado, error, activar, desactivar,
    caidos: Boolean(visto?.confirmada) && (actual === 'caidos' || actual === 'bloqueados'),
  }
}
