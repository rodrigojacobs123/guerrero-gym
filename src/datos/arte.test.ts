import 'fake-indexeddb/auto'
import { expect, test, vi } from 'vitest'
import { abrirAlmacen } from './almacen.ts'
import { actualizarArte, ARCHIVOS, arteGuardado } from './arte.ts'
import { crearGitHubFalso, TOKEN_FALSO } from './github-falso.ts'
import { crearRepo } from './github.ts'

let bases = 0
async function preparar(version = 'v1') {
  const github = crearGitHubFalso()
  for (const archivo of ARCHIVOS.frente) github.poner(`arte/forma1/${archivo}`, `${archivo} ${version}`)
  const almacen = await abrirAlmacen(`arte-${bases++}`)
  return { github, almacen, repo: crearRepo(TOKEN_FALSO, github.pedir) }
}
const descargas = (github: ReturnType<typeof crearGitHubFalso>) => github.pedidos.filter((p) => p.ruta.startsWith('contents/')).map((p) => p.ruta)
const texto = async (almacen: Awaited<ReturnType<typeof abrirAlmacen>>, archivo: string) => {
  const fuente = await arteGuardado(almacen, 'forma1', 'frente')
  return fuente && (await fetch(await fuente(archivo))).text()
}

test('sin nada guardado no hay arte; al descargarlo queda en el teléfono', async () => {
  const { almacen, repo } = await preparar()
  expect(await arteGuardado(almacen, 'forma1', 'frente')).toBeNull()
  expect(await actualizarArte(almacen, repo, 'forma1', 'frente')).toBe(true)
  expect(await texto(almacen, 'pelo.webp')).toBe('pelo.webp v1')
  expect((await almacen.leerArte('arte/forma1/pelo.webp'))!.archivo.type).toBe('image/webp')
})

test('la segunda vez no descarga nada, y después solo lo que cambió', async () => {
  const { almacen, repo, github } = await preparar()
  await actualizarArte(almacen, repo, 'forma1', 'frente')
  github.pedidos.length = 0
  expect(await actualizarArte(almacen, repo, 'forma1', 'frente')).toBe(false)
  expect(descargas(github)).toEqual([])
  github.poner('arte/forma1/ojos.webp', 'ojos.webp v2')
  expect(await actualizarArte(almacen, repo, 'forma1', 'frente')).toBe(true)
  expect(descargas(github)).toEqual(['contents/arte/forma1/ojos.webp'])
  expect(await texto(almacen, 'ojos.webp')).toBe('ojos.webp v2')
})

test('una descarga a medias no mezcla el arte nuevo con el anterior', async () => {
  const { almacen, github, repo } = await preparar()
  await actualizarArte(almacen, repo, 'forma1', 'frente')
  for (const archivo of ARCHIVOS.frente) github.poner(`arte/forma1/${archivo}`, `${archivo} v2`)
  const cortado = crearRepo(TOKEN_FALSO, (async (url, opciones) => {
    if (String(url).includes('silueta')) throw new TypeError('sin red')
    return github.pedir(url, opciones)
  }) as typeof fetch)
  await expect(actualizarArte(almacen, cortado, 'forma1', 'frente')).rejects.toThrow('Sin señal')
  for (const archivo of ARCHIVOS.frente) expect(await texto(almacen, archivo)).toBe(`${archivo} v1`)
})

test('si el repo aún no tiene el arte completo, no cambia nada', async () => {
  const { almacen, github, repo } = await preparar()
  github.archivos.delete('arte/forma1/zonas.json')
  expect(await actualizarArte(almacen, repo, 'forma1', 'frente')).toBe(false)
  expect(await arteGuardado(almacen, 'forma1', 'frente')).toBeNull()
})

test('cada vista se baja y se guarda por separado', async () => {
  const { almacen, github, repo } = await preparar()
  expect(ARCHIVOS.espalda).not.toContain('ojos.webp')
  expect(await actualizarArte(almacen, repo, 'forma1', 'espalda')).toBe(false)
  for (const archivo of ARCHIVOS.espalda) github.poner(`arte/forma1/espalda/${archivo}`, `${archivo} atrás`)
  expect(await actualizarArte(almacen, repo, 'forma1', 'espalda')).toBe(true)
  expect(await arteGuardado(almacen, 'forma1', 'frente')).toBeNull()
  const fuente = await arteGuardado(almacen, 'forma1', 'espalda')
  expect(await (await fetch(fuente!('pelo.webp'))).text()).toBe('pelo.webp atrás')
})

test('el arte png anterior sigue sirviendo hasta que baja el nuevo', async () => {
  const { almacen, repo } = await preparar()
  await almacen.guardarArte(ARCHIVOS.frente.map((a) => {
    const viejo = a.replace('.webp', '.png')
    return { ruta: `arte/forma1/${viejo}`, sha: 'viejo', archivo: new Blob([`${viejo} viejo`]) }
  }))
  expect(await texto(almacen, 'pelo.webp')).toBe('pelo.png viejo')
  await actualizarArte(almacen, repo, 'forma1', 'frente')
  expect(await texto(almacen, 'pelo.webp')).toBe('pelo.webp v1')
})

test('una imagen puede tardar más que un dato', async () => {
  const { almacen, repo } = await preparar()
  const espera = vi.spyOn(AbortSignal, 'timeout')
  await actualizarArte(almacen, repo, 'forma1', 'frente')
  expect(espera.mock.calls.map(([ms]) => ms)).toEqual([20_000, ...ARCHIVOS.frente.map(() => 90_000)])
})
