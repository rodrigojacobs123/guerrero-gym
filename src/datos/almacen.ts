import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { VACIO, type Guardado } from './tipos.ts'

export interface Almacen {
  leer(): Promise<Guardado>
  /** Lee y escribe en una sola transacción: dos cambios a la vez no se pisan. */
  cambiar(cambio: (g: Guardado) => Guardado): Promise<Guardado>
  leerToken(): Promise<string | null>
  guardarToken(token: string | null): Promise<void>
  /** La forma más alta cuya evolución ya se vio en este teléfono. Al empezar, la 1. */
  leerCinematicaVista(): Promise<number>
  guardarCinematicaVista(forma: number): Promise<void>
  /** También puede bajarla: una forma ganada por error y perdida al corregir no cuenta como vista. */
  fijarCinematicaVista(forma: number): Promise<void>
  /** La dirección de avisos de este teléfono que quedó guardada en el repo, o null. */
  leerAvisosActivos(): Promise<string | null>
  guardarAvisosActivos(direccion: string | null): Promise<void>
  leerArte(ruta: string): Promise<{ sha: string; archivo: Blob } | null>
  /** Todo en una transacción: o quedan todos los archivos o ninguno. */
  guardarArte(archivos: { ruta: string; sha: string; archivo: Blob }[]): Promise<void>
}

interface Esquema extends DBSchema {
  // Comparten cajón para no tener que migrar la base de los teléfonos que ya la usan.
  datos: { key: 'guardado' | 'cinematica' | 'avisos'; value: Guardado | number | string }
  secreto: { key: 'token'; value: string }
  arte: { key: string; value: { sha: string; tipo: string; bytes: ArrayBuffer } }
}

/** Lo guardado antes de que existieran los hábitos no los trae. */
const completar = (g: Guardado | undefined): Guardado => (g ? { ...VACIO, ...g } : VACIO)

export async function abrirAlmacen(nombre = 'guerrero'): Promise<Almacen> {
  const conectar = () => openDB<Esquema>(nombre, 1, {
    upgrade(bd) {
      bd.createObjectStore('datos')
      bd.createObjectStore('secreto')
      bd.createObjectStore('arte')
    },
  })
  let conexion = conectar()
  await conexion

  /** iOS puede cerrar la base cuando la app queda en segundo plano; entonces se reabre y se repite. Los cambios son funciones puras: repetirlos no duplica nada. */
  async function usar<T>(tarea: (bd: IDBPDatabase<Esquema>) => Promise<T>): Promise<T> {
    try {
      return await tarea(await conexion)
    } catch (e) {
      if (!(e instanceof DOMException) || !['InvalidStateError', 'UnknownError', 'AbortError'].includes(e.name)) throw e
      conexion = conectar()
      return tarea(await conexion)
    }
  }

  return {
    leer: () => usar(async (bd) => completar(await bd.get('datos', 'guardado') as Guardado | undefined)),
    cambiar: (cambio) => usar(async (bd) => {
      const tx = bd.transaction('datos', 'readwrite')
      try {
        const antes = completar(await tx.store.get('guardado') as Guardado | undefined)
        const despues = cambio(antes)
        if (despues !== antes) await tx.store.put(despues, 'guardado')
        await tx.done
        return despues
      } catch (e) {
        tx.done.catch(() => {})
        try { tx.abort() } catch { /* ya había terminado */ }
        throw e
      }
    }),
    leerToken: () => usar(async (bd) => (await bd.get('secreto', 'token')) ?? null),
    guardarToken: (token) => usar(async (bd) => {
      if (token === null) await bd.delete('secreto', 'token')
      else await bd.put('secreto', token, 'token')
    }),
    leerCinematicaVista: () => usar(async (bd) => (await bd.get('datos', 'cinematica') as number | undefined) ?? 1),
    guardarCinematicaVista: (forma) => usar(async (bd) => {
      const tx = bd.transaction('datos', 'readwrite')
      const antes = (await tx.store.get('cinematica') as number | undefined) ?? 1
      if (forma > antes) await tx.store.put(forma, 'cinematica')
      await tx.done
    }),
    fijarCinematicaVista: (forma) => usar(async (bd) => void await bd.put('datos', forma, 'cinematica')),
    leerAvisosActivos: () => usar(async (bd) => (await bd.get('datos', 'avisos') as string | undefined) ?? null),
    guardarAvisosActivos: (direccion) => usar(async (bd) => {
      if (direccion === null) await bd.delete('datos', 'avisos')
      else await bd.put('datos', direccion, 'avisos')
    }),
    leerArte: (ruta) => usar(async (bd) => {
      const guardado = await bd.get('arte', ruta)
      return guardado ? { sha: guardado.sha, archivo: new Blob([guardado.bytes], { type: guardado.tipo }) } : null
    }),
    guardarArte: async (archivos) => {
      // Los bytes se leen antes: IndexedDB cierra la transacción si se espera otra cosa.
      const listos = await Promise.all(archivos.map(async ({ ruta, sha, archivo }) =>
        ({ ruta, valor: { sha, tipo: archivo.type, bytes: await archivo.arrayBuffer() } })))
      await usar(async (bd) => {
        const tx = bd.transaction('arte', 'readwrite')
        await Promise.all([...listos.map(({ ruta, valor }) => tx.store.put(valor, ruta)), tx.done])
      })
    },
  }
}
