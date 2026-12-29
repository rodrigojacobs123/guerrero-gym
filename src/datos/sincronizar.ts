import type { Almacen } from './almacen.ts'
import { esArchivoDeDatos, EXPORTS, juntar, repartir, sinDatos } from './archivos.ts'
import { Conflicto, ErrorDeGitHub, REPO_DE_DATOS, type Repo } from './github.ts'
import { VACIO, type Guardado } from './tipos.ts'
import { comoTexto, unir } from './unir.ts'

const INTENTOS = 3
const CONEXION = 'datos/conexion.json'

const distintos = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Object.keys(a).filter((ruta) => comoTexto(a[ruta]) !== comoTexto(b[ruta])).sort()

/**
 * Para la primera conexión: lo que el teléfono asignó a mano, menos lo que el repo ya tiene.
 * Se une aunque uno de los dos venga de un respaldo: sin token no se pudo avisar qué días se perderían.
 */
const alEstrenar = (local: Guardado, remoto: Guardado): Guardado =>
  ({ ...local, restaurado: remoto.restaurado, zonas: Object.fromEntries(Object.entries(local.zonas).filter(([e]) => !Object.hasOwn(remoto.zonas, e))) })

async function intentar(almacen: Almacen, repo: Repo, estreno: boolean) {
  const lista = (await repo.listar('datos')).filter((a) => esArchivoDeDatos(a.ruta))
  const leidos = await Promise.all(lista.map(async ({ ruta }) => [ruta, await repo.leer(ruta)] as const))
  const remotos = Object.fromEntries(leidos.map(([ruta, { contenido }]) => [ruta, contenido]))
  const versiones = Object.fromEntries(leidos.map(([ruta, { sha }]) => [ruta, sha]))
  let remoto: Guardado
  try {
    remoto = juntar(remotos)
  } catch (e) {
    throw new ErrorDeGitHub('github', (e as Error).message)
  }

  let antes = VACIO
  // Se une con lo último guardado: lo que se marque durante la descarga también cuenta.
  const unido = await almacen.cambiar((local) => {
    antes = local
    const juntos = unir(estreno ? alEstrenar(local, remoto) : local, remoto)
    return comoTexto(juntos) === comoTexto(local) ? local : juntos
  })

  const deseados = repartir(unido)
  for (const ruta of Object.keys(remotos)) if (ruta !== EXPORTS) deseados[ruta] ??= sinDatos(ruta)
  const recibidos = distintos(repartir(unido), repartir(antes))
  // Si la subida se corta antes del último, el repo sigue sin la fecha de restauración y el teléfono vuelve a ganar.
  const subidos = distintos(deseados, remotos).sort((a, b) => Number(a === EXPORTS) - Number(b === EXPORTS))
  // De uno en uno: GitHub rechaza escrituras simultáneas en el mismo repo.
  for (const ruta of subidos) await repo.escribir(ruta, deseados[ruta], versiones[ruta] ?? null)
  return { subidos, recibidos }
}

/** Descarga, une y sube. Si otro equipo se adelanta, vuelve a empezar con sus cambios incluidos. */
export async function sincronizar(almacen: Almacen, repo: Repo, estreno = false): Promise<{ subidos: string[]; recibidos: string[] }> {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      return await intentar(almacen, repo, estreno)
    } catch (e) {
      if (!(e instanceof Conflicto)) throw e
    }
  }
  throw new ErrorDeGitHub('github', 'Otro equipo está guardando al mismo tiempo. Lo intentaré después.')
}

/**
 * Prueba un token antes de guardarlo: tiene que poder leer y escribir.
 * Si este teléfono nunca se había conectado, manda la tabla de zonas del repo sobre la elegida a mano.
 */
export async function conectarRepo(almacen: Almacen, repo: Repo): Promise<void> {
  const estreno = !(await almacen.leerToken())
  const sha = (await repo.listar('datos')).find((a) => a.ruta === CONEXION)?.sha ?? null
  try {
    await repo.escribir(CONEXION, { version: 1, conectado: new Date().toISOString() }, sha)
  } catch (e) {
    if (e instanceof ErrorDeGitHub && e.problema === 'permiso')
      throw new ErrorDeGitHub('permiso', `El token puede leer ${REPO_DE_DATOS}, pero no guardar. En GitHub, cambia su permiso Contents a Read and write.`)
    if (!(e instanceof Conflicto)) throw e // otro equipo se adelantó: escribir sí se puede
  }
  await sincronizar(almacen, repo, estreno)
}
