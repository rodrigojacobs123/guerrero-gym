import { useEffect, useRef, useState } from 'react'
import { actualizarArte, arteGuardado, carpetaDe, type Vista } from '../datos/arte'
import { crearRepo } from '../datos/github'
import type { FuenteDeArte } from '../guerrero/Guerrero'
import type { AppGuerrero } from './usarGuerrero'

const FORMA = 'forma1'
const VISTAS: Vista[] = ['frente', 'espalda']

/** null si todavía no hay arte en el teléfono; undefined mientras se busca. */
export type Fuentes = Record<Vista, FuenteDeArte | null | undefined>

/** En desarrollo, si el teléfono no tiene arte, sale de la carpeta privada de la Mac. */
async function deLaMac(vista: Vista): Promise<FuenteDeArte | null> {
  if (!import.meta.env.DEV) return null
  const pedir = (archivo: string) => fetch(`/arte-privado/${carpetaDe(FORMA, vista)}/${archivo}`)
  // La espalda es opcional: se pregunta antes de ofrecerla.
  if (vista === 'espalda' && !(await pedir('zonas.json')).ok) return null
  return async (archivo) => {
    const respuesta = await pedir(archivo)
    if (!respuesta.ok) throw new Error(archivo)
    return respuesta.blob()
  }
}

/** Muestra de inmediato el arte del teléfono y, una vez por sesión, busca si hay uno nuevo. */
export function usarArte({ almacen, sincro }: AppGuerrero): { fuentes: Fuentes; descargando: boolean } {
  const [fuentes, setFuentes] = useState<Fuentes>({ frente: undefined, espalda: undefined })
  const [descargando, setDescargando] = useState(false)
  const revisado = useRef(false)

  useEffect(() => {
    for (const vista of VISTAS) {
      void arteGuardado(almacen, FORMA, vista).catch(() => null)
        .then(async (guardada) => guardada ?? await deLaMac(vista).catch(() => null))
        .then((fuente) => setFuentes((previas) => ({ ...previas, [vista]: fuente })))
    }
  }, [almacen])

  useEffect(() => {
    if (sincro.fase !== 'al día' || revisado.current) return
    revisado.current = true
    const revisar = async () => {
      const token = await almacen.leerToken()
      if (!token) return
      setDescargando(true)
      // Primero el frente, que es lo que se ve al abrir.
      for (const vista of VISTAS) {
        if (!await actualizarArte(almacen, crearRepo(token), FORMA, vista)) continue
        const nueva = await arteGuardado(almacen, FORMA, vista)
        if (nueva) setFuentes((previas) => ({ ...previas, [vista]: nueva }))
      }
    }
    // Sin red se queda el arte que había; se vuelve a buscar en la próxima sincronización.
    revisar().catch(() => (revisado.current = false)).finally(() => setDescargando(false))
  }, [almacen, sincro.fase])

  return { fuentes, descargando }
}
