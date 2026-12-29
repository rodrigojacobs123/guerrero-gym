import { CARPETA, SUSCRIPCION, ULTIMO, type ArchivoSuscripcion, type Suscripcion, type UltimoAviso } from '../avisos/archivos.ts'
import type { EnRepo } from '../avisos/situacion.ts'
import { Conflicto, ErrorDeGitHub, type Repo } from './github.ts'

const INTENTOS = 3

export async function leerAvisos(repo: Repo): Promise<EnRepo> {
  const rutas = (await repo.listar(CARPETA)).map((a) => a.ruta)
  const leer = async (ruta: string) => rutas.includes(ruta) ? (await repo.leer(ruta)).contenido : null
  const [archivo, ultimo] = await Promise.all([leer(SUSCRIPCION), leer(ULTIMO)])
  return { archivo: archivo as ArchivoSuscripcion | null, ultimo: ultimo as UltimoAviso | null }
}

/** null los desactiva. Vuelve a intentarlo si la sincronización guarda al mismo tiempo. */
export async function guardarSuscripcion(repo: Repo, suscripcion: Suscripcion | null, ahora: Date): Promise<void> {
  const archivo: ArchivoSuscripcion = { version: 1, suscripcion, cambiada: ahora.toISOString() }
  for (let intento = 1; intento <= INTENTOS; intento++) {
    const sha = (await repo.listar(CARPETA)).find((a) => a.ruta === SUSCRIPCION)?.sha ?? null
    try {
      return void await repo.escribir(SUSCRIPCION, archivo, sha)
    } catch (e) {
      if (!(e instanceof Conflicto)) throw e
    }
  }
  throw new ErrorDeGitHub('github', 'Otro equipo está guardando al mismo tiempo. Inténtalo otra vez.')
}
