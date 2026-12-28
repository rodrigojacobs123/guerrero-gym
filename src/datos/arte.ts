import type { Almacen } from './almacen.ts'
import type { Repo } from './github.ts'

/** Los archivos que forman a un guerrero. */
export const ARCHIVOS = ['zonas.json', 'delgado.png', 'musculoso.png', 'pelo.png', 'ojos.png', 'silueta.png']

const rutaDe = (forma: string, archivo: string) => `arte/${forma}/${archivo}`

/** El arte que ya está en el teléfono, listo para dibujar. null si falta algún archivo. */
export async function arteGuardado(almacen: Almacen, forma: string): Promise<((archivo: string) => string) | null> {
  const guardados = await Promise.all(ARCHIVOS.map((archivo) => almacen.leerArte(rutaDe(forma, archivo))))
  if (guardados.some((g) => !g)) return null
  const direcciones = Object.fromEntries(guardados.map((g, i) => [ARCHIVOS[i], URL.createObjectURL(g!.archivo)]))
  return (archivo) => direcciones[archivo]
}

/** Baja del repo privado solo lo que cambió. Dice si hay arte nuevo en el teléfono. */
export async function actualizarArte(almacen: Almacen, repo: Repo, forma: string): Promise<boolean> {
  const remotos = new Map((await repo.listar(`arte/${forma}`)).map((a) => [a.ruta, a.sha]))
  const rutas = ARCHIVOS.map((archivo) => rutaDe(forma, archivo))
  if (!rutas.every((ruta) => remotos.has(ruta))) return false

  const guardados = await Promise.all(rutas.map((ruta) => almacen.leerArte(ruta)))
  const pendientes = rutas.filter((ruta, i) => guardados[i]?.sha !== remotos.get(ruta))
  // Primero se baja todo y luego se guarda junto: si la red se corta, queda el arte anterior completo.
  const nuevos = await Promise.all(pendientes.map(async (ruta) => {
    const archivo = await repo.descargar(ruta)
    const tipo = ruta.endsWith('.png') ? 'image/png' : 'application/json'
    return { ruta, sha: remotos.get(ruta)!, archivo: new Blob([archivo], { type: tipo }) }
  }))
  if (nuevos.length) await almacen.guardarArte(nuevos)
  return nuevos.length > 0
}
