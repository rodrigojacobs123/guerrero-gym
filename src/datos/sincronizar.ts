import type { Almacen } from './almacen.ts'
import { esArchivoDeDatos, juntar, MES_VACIO, repartir } from './archivos.ts'
import { Conflicto, ErrorDeGitHub, type Repo } from './github.ts'
import { VACIO, type Guardado } from './tipos.ts'
import { comoTexto, unir } from './unir.ts'

const INTENTOS = 3

const distintos = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Object.keys(a).filter((ruta) => comoTexto(a[ruta]) !== comoTexto(b[ruta])).sort()

async function intentar(almacen: Almacen, repo: Repo) {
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
    const juntos = unir(local, remoto)
    return comoTexto(juntos) === comoTexto(local) ? local : juntos
  })

  const deseados = repartir(unido)
  for (const ruta of Object.keys(remotos)) if (ruta.includes('/entrenamientos/')) deseados[ruta] ??= MES_VACIO
  const recibidos = distintos(repartir(unido), repartir(antes))
  const subidos = distintos(deseados, remotos)
  // De uno en uno: GitHub rechaza escrituras simultáneas en el mismo repo.
  for (const ruta of subidos) await repo.escribir(ruta, deseados[ruta], versiones[ruta] ?? null)
  return { subidos, recibidos }
}

/** Descarga, une y sube. Si otro equipo se adelanta, vuelve a empezar con sus cambios incluidos. */
export async function sincronizar(almacen: Almacen, repo: Repo): Promise<{ subidos: string[]; recibidos: string[] }> {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    try {
      return await intentar(almacen, repo)
    } catch (e) {
      if (!(e instanceof Conflicto)) throw e
    }
  }
  throw new ErrorDeGitHub('github', 'Otro equipo está guardando al mismo tiempo. Lo intentaré después.')
}
