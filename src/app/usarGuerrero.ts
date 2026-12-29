import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as acciones from '../datos/acciones'
import { abrirAlmacen, type Almacen } from '../datos/almacen'
import { crearRepo, ErrorDeGitHub, type Problema } from '../datos/github'
import { conectarRepo, sincronizar } from '../datos/sincronizar'
import type { Guardado } from '../datos/tipos'
import { calcularEstado, type Estado } from '../reglas/estado'
import { fechaMexico } from '../reglas/fechas'
import type { Actividad, Fecha, Zona } from '../reglas/tipos'

const ESPERA_PARA_SUBIR = 2000
const REVISAR_LA_HORA = 5000

export type Sincro = {
  fase: 'sin token' | 'al día' | 'pendiente' | 'sincronizando' | Problema
  mensaje?: string
  ahora(): Promise<void>
  /** Prueba que el token lea y escriba, y solo entonces lo guarda. Si falla, lanza ErrorDeGitHub. */
  conectar(token: string): Promise<void>
  /** Olvida el token. Los datos se quedan en el teléfono. */
  desconectar(): Promise<void>
}

export type AppGuerrero = {
  almacen: Almacen
  guardado: Guardado
  estado: Estado
  hoy: Fecha
  /** Las acciones dicen si quedó guardado. Si no, `fallo` lleva el mensaje. */
  marcar(fecha: Fecha, actividad: Actividad): Promise<boolean>
  /** Marca el día que sea al tocar, aunque la pantalla se haya quedado abierta desde ayer. */
  marcarHoy(actividad: Actividad): Promise<boolean>
  cambiarActividades(fecha: Fecha, actividades: Actividad[]): Promise<boolean>
  deshacer(fecha: Fecha): Promise<boolean>
  aplicar(cambio: (g: Guardado) => Guardado): Promise<boolean>
  fallo: string
  sincro: Sincro
}

/** El músculo de cada zona como se ve hoy, ya con lo que restan las semanas incumplidas. */
export const nivelesVisibles = (estado: Estado) =>
  Object.fromEntries(Object.entries(estado.zonas).map(([zona, { nivelVisible }]) => [zona, nivelVisible])) as Record<Zona, number>

export const ContextoGuerrero = createContext<AppGuerrero | null>(null)
export function usarGuerrero(): AppGuerrero {
  const app = useContext(ContextoGuerrero)
  if (!app) throw new Error('usarGuerrero solo funciona dentro de la app')
  return app
}

/** Datos del teléfono, estado calculado y sincronización. null mientras abre. */
export function iniciarGuerrero(): { app: AppGuerrero | null; error: string } {
  const [almacen, setAlmacen] = useState<Almacen | null>(null)
  const [guardado, setGuardado] = useState<Guardado | null>(null)
  const [hoy, setHoy] = useState(() => fechaMexico(new Date()))
  const [fase, setFase] = useState<Pick<Sincro, 'fase' | 'mensaje'>>({ fase: 'sin token' })
  const [error, setError] = useState('')
  const [fallo, setFallo] = useState('')
  const enCurso = useRef<Promise<void> | null>(null)
  const repetir = useRef(false)
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    let vigente = true
    navigator.storage?.persist?.().catch(() => {}) // pide que iOS no borre los datos por falta de espacio
    abrirAlmacen()
      .then(async (nuevo) => [nuevo, await nuevo.leer()] as const)
      .then(([nuevo, datos]) => {
        if (!vigente) return
        setAlmacen(nuevo)
        setGuardado(datos)
      })
      .catch(() => vigente && setError('No pude abrir los datos guardados en este teléfono. Cierra la app y vuelve a abrirla.'))
    return () => void (vigente = false)
  }, [])

  const sincronizarAhora = useCallback((): Promise<void> => {
    if (!almacen) return Promise.resolve()
    if (enCurso.current) {
      repetir.current = true
      return enCurso.current
    }
    clearTimeout(espera.current)
    const tarea = async () => {
      const token = await almacen.leerToken()
      if (!token) return setFase({ fase: 'sin token' })
      setFase({ fase: 'sincronizando' })
      try {
        do {
          repetir.current = false
          await sincronizar(almacen, crearRepo(token))
          setGuardado(await almacen.leer())
        } while (repetir.current)
        setFase({ fase: 'al día' })
      } catch (e) {
        setGuardado(await almacen.leer())
        const { problema, message } = e instanceof ErrorDeGitHub ? e : new ErrorDeGitHub('github')
        setFase({ fase: problema, mensaje: message })
      }
    }
    enCurso.current = tarea().finally(() => (enCurso.current = null))
    return enCurso.current
  }, [almacen])

  useEffect(() => {
    if (!almacen) return
    void sincronizarAhora()
    const revisar = () => setHoy(fechaMexico(new Date()))
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      revisar()
      void almacen.leer().then(setGuardado)
      void sincronizarAhora()
    }
    const alConectar = () => void sincronizarAhora()
    const reloj = setInterval(revisar, REVISAR_LA_HORA)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('online', alConectar)
    return () => {
      clearInterval(reloj)
      clearTimeout(espera.current)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('online', alConectar)
    }
  }, [almacen, sincronizarAhora])

  const aplicar = useCallback(async (cambio: (g: Guardado) => Guardado) => {
    if (!almacen) return false
    setHoy(fechaMexico(new Date()))
    try {
      setGuardado(await almacen.cambiar(cambio))
    } catch {
      setFallo('No pude guardar ese cambio. Revisa que tu iPhone tenga espacio libre e inténtalo otra vez.')
      return false
    }
    setFallo('')
    setFase((f) => (f.fase === 'al día' ? { fase: 'pendiente' } : f))
    clearTimeout(espera.current)
    espera.current = setTimeout(() => void sincronizarAhora(), ESPERA_PARA_SUBIR)
    return true
  }, [almacen, sincronizarAhora])

  const conectar = useCallback(async (token: string) => {
    if (!almacen) return
    await enCurso.current
    try {
      await conectarRepo(almacen, crearRepo(token))
    } finally {
      setGuardado(await almacen.leer())
    }
    await almacen.guardarToken(token)
    await sincronizarAhora()
  }, [almacen, sincronizarAhora])

  const desconectar = useCallback(async () => {
    if (!almacen) return
    clearTimeout(espera.current)
    await enCurso.current
    await almacen.guardarToken(null)
    setFase({ fase: 'sin token' })
  }, [almacen])

  const estado = useMemo(
    () => guardado && calcularEstado(acciones.aDatos(guardado), new Date()),
    [guardado, hoy],
  )

  const app = useMemo(() => almacen && guardado && estado && {
    almacen, guardado, estado, hoy, aplicar, fallo,
    marcar: (fecha: Fecha, actividad: Actividad) => aplicar((g) => acciones.marcar(g, fecha, new Date(), actividad)),
    cambiarActividades: (fecha: Fecha, actividades: Actividad[]) => aplicar((g) => acciones.cambiarActividades(g, fecha, actividades, new Date())),
    marcarHoy: (actividad: Actividad) => {
      const ahora = new Date()
      return aplicar((g) => acciones.marcar(g, fechaMexico(ahora), ahora, actividad))
    },
    deshacer: (fecha: Fecha) => aplicar((g) => acciones.deshacer(g, fecha, new Date())),
    sincro: { ...fase, ahora: sincronizarAhora, conectar, desconectar },
  }, [almacen, guardado, estado, hoy, aplicar, fallo, fase, sincronizarAhora, conectar, desconectar])

  return { app, error }
}
