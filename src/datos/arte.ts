import type { Almacen } from './almacen.ts'
import type { Repo } from './github.ts'

export type Vista = 'frente' | 'espalda'

/** Los archivos que forman a un guerrero, visto por delante o por detrás. */
export const ARCHIVOS: Record<Vista, string[]> = {
  frente: ['zonas.json', 'delgado.webp', 'musculoso.webp', 'pelo.webp', 'ojos.webp', 'silueta.webp'],
  espalda: ['zonas.json', 'delgado.webp', 'musculoso.webp', 'pelo.webp', 'silueta.webp'],
}

export const carpetaDe = (forma: string, vista: Vista) => (vista === 'frente' ? forma : `${forma}/espalda`)
const rutaDe = (forma: string, vista: Vista, archivo: string) => `arte/${carpetaDe(forma, vista)}/${archivo}`
/** Así se llamaban antes de aligerarlos: un teléfono puede tener todavía esos. */
const enPng = (archivo: string) => archivo.replace('.webp', '.png')

/** El arte que ya está en el teléfono, listo para dibujar. null si falta algún archivo. */
export async function arteGuardado(almacen: Almacen, forma: string, vista: Vista): Promise<((archivo: string) => string) | null> {
  const leer = (nombre: (archivo: string) => string) =>
    Promise.all(ARCHIVOS[vista].map((archivo) => almacen.leerArte(rutaDe(forma, vista, nombre(archivo)))))
  let guardados = await leer((archivo) => archivo)
  if (guardados.some((g) => !g)) guardados = await leer(enPng)
  if (guardados.some((g) => !g)) return null
  const direcciones = Object.fromEntries(guardados.map((g, i) => [ARCHIVOS[vista][i], URL.createObjectURL(g!.archivo)]))
  return (archivo) => direcciones[archivo]
}

/** Baja del repo privado solo lo que cambió. Dice si hay arte nuevo en el teléfono. */
export async function actualizarArte(almacen: Almacen, repo: Repo, forma: string, vista: Vista): Promise<boolean> {
  const remotos = new Map((await repo.listar(`arte/${carpetaDe(forma, vista)}`)).map((a) => [a.ruta, a.sha]))
  const rutas = ARCHIVOS[vista].map((archivo) => rutaDe(forma, vista, archivo))
  if (!rutas.every((ruta) => remotos.has(ruta))) return false

  const guardados = await Promise.all(rutas.map((ruta) => almacen.leerArte(ruta)))
  const pendientes = rutas.filter((ruta, i) => guardados[i]?.sha !== remotos.get(ruta))
  // Primero se baja todo y luego se guarda junto: si la red se corta, queda el arte anterior completo.
  const nuevos = await Promise.all(pendientes.map(async (ruta) => {
    const archivo = await repo.descargar(ruta)
    const tipo = ruta.endsWith('.webp') ? 'image/webp' : 'application/json'
    return { ruta, sha: remotos.get(ruta)!, archivo: new Blob([archivo], { type: tipo }) }
  }))
  if (nuevos.length) await almacen.guardarArte(nuevos)
  return nuevos.length > 0
}
