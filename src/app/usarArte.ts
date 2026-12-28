import { useEffect, useRef, useState } from 'react'
import { actualizarArte, arteGuardado } from '../datos/arte'
import { crearRepo } from '../datos/github'
import type { FuenteDeArte } from '../guerrero/Guerrero'
import type { AppGuerrero } from './usarGuerrero'

// En desarrollo, si el teléfono no tiene arte, sale de la carpeta privada de la Mac.
const deLaMac: FuenteDeArte | null = import.meta.env.DEV ? (archivo) => `/arte-privado/forma1/${archivo}` : null

/** Muestra de inmediato el arte del teléfono y, una vez por sesión, busca si hay uno nuevo. */
export function usarArte({ almacen, sincro }: AppGuerrero): { fuente: FuenteDeArte | null | undefined; descargando: boolean } {
  const [fuente, setFuente] = useState<FuenteDeArte | null>()
  const [descargando, setDescargando] = useState(false)
  const revisado = useRef(false)

  useEffect(() => {
    // Con función: React ejecutaría la fuente si se la pasáramos directamente.
    void arteGuardado(almacen, 'forma1', 'frente').catch(() => null).then((guardada) => setFuente(() => guardada ?? deLaMac))
  }, [almacen])

  useEffect(() => {
    if (sincro.fase !== 'al día' || revisado.current) return
    revisado.current = true
    const revisar = async () => {
      const token = await almacen.leerToken()
      if (!token) return
      setDescargando(true)
      if (!await actualizarArte(almacen, crearRepo(token), 'forma1', 'frente')) return
      const nueva = await arteGuardado(almacen, 'forma1', 'frente')
      if (nueva) setFuente(() => nueva)
    }
    // Sin red se queda el arte que había; se vuelve a buscar en la próxima sincronización.
    revisar().catch(() => (revisado.current = false)).finally(() => setDescargando(false))
  }, [almacen, sincro.fase])

  return { fuente, descargando }
}
