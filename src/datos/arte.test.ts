import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { abrirAlmacen } from './almacen.ts'
import { actualizarArte, ARCHIVOS, arteGuardado } from './arte.ts'
import { crearGitHubFalso, TOKEN_FALSO } from './github-falso.ts'
import { crearRepo } from './github.ts'

let bases = 0
async function preparar(version = 'v1') {
  const github = crearGitHubFalso()
  for (const archivo of ARCHIVOS) github.poner(`arte/forma1/${archivo}`, `${archivo} ${version}`)
  const almacen = await abrirAlmacen(`arte-${bases++}`)
  return { github, almacen, repo: crearRepo(TOKEN_FALSO, github.pedir) }
}
const descargas = (github: ReturnType<typeof crearGitHubFalso>) => github.pedidos.filter((p) => p.ruta.startsWith('contents/')).map((p) => p.ruta)
const texto = async (almacen: Awaited<ReturnType<typeof abrirAlmacen>>, archivo: string) => {
  const fuente = await arteGuardado(almacen, 'forma1')
  return fuente && (await fetch(await fuente(archivo))).text()
}

test('sin nada guardado no hay arte; al descargarlo queda en el teléfono', async () => {
  const { almacen, repo } = await preparar()
  expect(await arteGuardado(almacen, 'forma1')).toBeNull()
  expect(await actualizarArte(almacen, repo, 'forma1')).toBe(true)
  expect(await texto(almacen, 'pelo.png')).toBe('pelo.png v1')
  expect((await almacen.leerArte('arte/forma1/pelo.png'))!.archivo.type).toBe('image/png')
})

test('la segunda vez no descarga nada, y después solo lo que cambió', async () => {
  const { almacen, repo, github } = await preparar()
  await actualizarArte(almacen, repo, 'forma1')
  github.pedidos.length = 0
  expect(await actualizarArte(almacen, repo, 'forma1')).toBe(false)
  expect(descargas(github)).toEqual([])
  github.poner('arte/forma1/ojos.png', 'ojos.png v2')
  expect(await actualizarArte(almacen, repo, 'forma1')).toBe(true)
  expect(descargas(github)).toEqual(['contents/arte/forma1/ojos.png'])
  expect(await texto(almacen, 'ojos.png')).toBe('ojos.png v2')
})

test('una descarga a medias no mezcla el arte nuevo con el anterior', async () => {
  const { almacen, github, repo } = await preparar()
  await actualizarArte(almacen, repo, 'forma1')
  for (const archivo of ARCHIVOS) github.poner(`arte/forma1/${archivo}`, `${archivo} v2`)
  const cortado = crearRepo(TOKEN_FALSO, (async (url, opciones) => {
    if (String(url).includes('silueta')) throw new TypeError('sin red')
    return github.pedir(url, opciones)
  }) as typeof fetch)
  await expect(actualizarArte(almacen, cortado, 'forma1')).rejects.toThrow('Sin señal')
  for (const archivo of ARCHIVOS) expect(await texto(almacen, archivo)).toBe(`${archivo} v1`)
})

test('si el repo aún no tiene el arte completo, no cambia nada', async () => {
  const { almacen, github, repo } = await preparar()
  github.archivos.delete('arte/forma1/zonas.json')
  expect(await actualizarArte(almacen, repo, 'forma1')).toBe(false)
  expect(await arteGuardado(almacen, 'forma1')).toBeNull()
})
