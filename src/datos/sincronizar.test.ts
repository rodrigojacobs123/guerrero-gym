import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { borrarDias, fusionar } from '../excel/fusionar.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import { aDatos, asignarZona, deshacer, marcar } from './acciones.ts'
import { abrirAlmacen, type Almacen } from './almacen.ts'
import { crearGitHubFalso, TOKEN_FALSO } from './github-falso.ts'
import { crearRepo } from './github.ts'
import { conectarRepo, sincronizar } from './sincronizar.ts'
import { VACIO, type Guardado } from './tipos.ts'

const lunes = new Date('2027-01-04T18:00:00Z')
const masTarde = new Date('2027-01-04T19:00:00Z')
let numero = 0
let telefono: Almacen
let github: ReturnType<typeof crearGitHubFalso>
const nuevo = () => abrirAlmacen(`sincro-${numero++}`)
const repo = (pedir: typeof fetch = github.pedir, token = TOKEN_FALSO) => crearRepo(token, pedir)
const fechas = async (a: Almacen) => aDatos(await a.leer()).marcas.map((m) => m.fecha)
const lleno = (g: Guardado): Guardado => ({
  ...asignarZona(marcar(g, '2027-01-04', lunes), 'Extensión de prueba', 'triceps', lunes),
  historial: fusionar(g.historial, { exportado: '2027-01-04T08:00:00', series: [serie('2026-12-29', 60, 8), serie('2027-01-02', 60, 9)] }).historial,
})

beforeEach(async () => {
  telefono = await nuevo()
  github = crearGitHubFalso()
})

test('un repo vacío recibe todo, y repetir no sube nada', async () => {
  await telefono.cambiar(lleno)
  expect((await sincronizar(telefono, repo())).subidos).toHaveLength(5)
  expect(await sincronizar(telefono, repo())).toEqual({ subidos: [], recibidos: [] })
})

test('un teléfono nuevo recupera todo, acentos incluidos', async () => {
  await telefono.cambiar(lleno)
  await sincronizar(telefono, repo())
  const otro = await nuevo()
  const { subidos, recibidos } = await sincronizar(otro, repo())
  expect([subidos.length, recibidos.length]).toEqual([0, 5])
  expect(await otro.leer()).toEqual(await telefono.leer())
})

test('si otro equipo se adelanta, reintenta y quedan los dos cambios', async () => {
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  const mac = marcar(VACIO, '2027-01-03', lunes)
  github.antesDeEscribir = (ruta) => {
    github.antesDeEscribir = null
    github.poner(ruta, { version: 1, marcas: mac.marcas })
  }
  await sincronizar(telefono, repo())
  expect(await fechas(telefono)).toEqual(['2027-01-03', '2027-01-04'])
  expect(Object.keys(github.ver('datos/marcas.json').marcas).sort()).toEqual(['2027-01-03', '2027-01-04'])
})

test('si el choque no cede, avisa después de 3 intentos y conserva los datos', async () => {
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  let vez = 0
  github.antesDeEscribir = (ruta) => github.poner(ruta, { version: 1, marcas: {}, vez: vez++ })
  await expect(sincronizar(telefono, repo())).rejects.toMatchObject({ problema: 'github' })
  expect(vez).toBe(3)
  expect(await fechas(telefono)).toEqual(['2027-01-04'])
})

test('una marca hecha mientras sincroniza no se pierde', async () => {
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  const pedir: typeof fetch = async (url, opciones) => {
    if (String(url).includes('trees')) await telefono.cambiar((g) => marcar(g, '2027-01-03', lunes))
    return github.pedir(url, opciones)
  }
  await sincronizar(telefono, repo(pedir))
  expect(await fechas(telefono)).toEqual(['2027-01-03', '2027-01-04'])
})

test('un día deshecho y un entrenamiento borrado tampoco regresan del repo', async () => {
  await telefono.cambiar(lleno)
  await sincronizar(telefono, repo())
  await telefono.cambiar((g) => ({ ...deshacer(g, '2027-01-04', masTarde), historial: borrarDias(g.historial, ['2026-12-29'], masTarde) }))
  await sincronizar(telefono, repo())
  expect(await fechas(telefono)).toEqual([])
  expect(Object.keys((await telefono.leer()).historial.dias)).toEqual(['2027-01-02'])
  expect(github.ver('datos/entrenamientos/2026-12.json').dias).toEqual({})
  expect(await sincronizar(telefono, repo())).toEqual({ subidos: [], recibidos: [] })
})

test('explica cada problema y no cambia nada', async () => {
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  const antes = await telefono.leer()
  const falla = (pedir: typeof fetch, token?: string) => sincronizar(telefono, repo(pedir, token))
  const con = (status: number): typeof fetch => async () => new Response('{}', { status })
  await expect(falla(async () => { throw new TypeError('Load failed') })).rejects.toMatchObject({ problema: 'sin señal' })
  await expect(falla(async () => { throw new DOMException('', 'TimeoutError') })).rejects.toMatchObject({ problema: 'sin señal' })
  const vencido = { problema: 'token', message: 'Tu token venció o está mal copiado. Crea otro y pégalo en Ajustes.' }
  await expect(falla(github.pedir, 'otro')).rejects.toMatchObject(vencido)
  await expect(falla(github.pedir, 'pegué “otra” cosa')).rejects.toMatchObject(vencido)
  for (const status of [403, 404]) await expect(falla(con(status))).rejects.toMatchObject({
    problema: 'permiso',
    message: 'El token no puede abrir guerrero-gym-datos. Revisa que tenga acceso a ese repositorio, con permiso de contenido para leer y escribir.',
  })
  await expect(falla(con(500))).rejects.toMatchObject({ problema: 'github' })
  expect(await telefono.leer()).toEqual(antes)
})

test('un token que solo puede leer lo dice al intentar guardar', async () => {
  github.poner('README.md', 'hola')
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  const soloLee: typeof fetch = async (url, o) => (o?.method === 'PUT' ? new Response('{}', { status: 403 }) : github.pedir(url, o))
  await expect(sincronizar(telefono, repo(soloLee))).rejects.toMatchObject({ problema: 'permiso' })
})

test('un archivo dañado en el repo no se sobrescribe', async () => {
  await telefono.cambiar((g) => marcar(g, '2027-01-04', lunes))
  for (const roto of ['{"version":1,', '{"version":1}']) {
    github.poner('datos/marcas.json', roto)
    await expect(sincronizar(telefono, repo())).rejects.toMatchObject({ problema: 'github', message: expect.stringContaining('datos/marcas.json') })
    expect(new TextDecoder().decode(github.archivos.get('datos/marcas.json'))).toBe(roto)
  }
})

test('pide siempre respuestas frescas y nunca sube el token', async () => {
  await telefono.guardarToken(TOKEN_FALSO)
  await telefono.cambiar(lleno)
  await sincronizar(telefono, repo())
  expect(github.pedidos.every((p) => p.cache === 'no-store')).toBe(true)
  for (const { ruta, cuerpo } of github.pedidos) expect(ruta + cuerpo).not.toContain(TOKEN_FALSO)
  for (const bytes of github.archivos.values()) expect(new TextDecoder().decode(bytes)).not.toContain(TOKEN_FALSO)
})

const tablaDelRepo = () => github.poner('datos/zonas.json', { version: 1, zonas: {
  'Fondos inventados': { zona: 'triceps', soloRecords: true, cambiada: '2026-12-28T10:00:00.000Z' },
} })
const zonasDe = async (a: Almacen) => Object.fromEntries(Object.entries((await a.leer()).zonas).map(([e, { cambiada: _, ...z }]) => [e, z]))
const aMano = (g: Guardado) => asignarZona(asignarZona(g, 'Fondos inventados', 'hombros', lunes), 'Remo inventado', 'espalda', lunes)

test('al conectar por primera vez gana la tabla del repo', async () => {
  tablaDelRepo()
  await telefono.cambiar(aMano)
  await conectarRepo(telefono, repo())
  const esperado = { 'Fondos inventados': { zona: 'triceps', soloRecords: true }, 'Remo inventado': { zona: 'espalda' } }
  expect(await zonasDe(telefono)).toEqual(esperado)
  const enRepo = github.ver('datos/zonas.json').zonas
  expect([enRepo['Fondos inventados'].zona, enRepo['Remo inventado'].zona]).toEqual(['triceps', 'espalda'])
})

test('las correcciones hechas ya conectado sí ganan, también al cambiar un token vencido', async () => {
  tablaDelRepo()
  await conectarRepo(telefono, repo())
  await telefono.guardarToken(TOKEN_FALSO)
  await telefono.cambiar(aMano)
  await conectarRepo(telefono, repo())
  expect((await zonasDe(telefono))['Fondos inventados'].zona).toBe('hombros')
  expect(github.ver('datos/zonas.json').zonas['Fondos inventados'].zona).toBe('hombros')
})

test('un token de solo lectura se rechaza al pegarlo, aunque no haya nada que subir', async () => {
  tablaDelRepo()
  const soloLee: typeof fetch = async (url, o) => (o?.method === 'PUT' ? new Response('{}', { status: 403 }) : github.pedir(url, o))
  await expect(conectarRepo(telefono, repo(soloLee))).rejects.toMatchObject({
    problema: 'permiso',
    message: 'El token puede leer guerrero-gym-datos, pero no guardar. En GitHub, cambia su permiso Contents a Read and write.',
  })
  expect(await telefono.leer()).toEqual(VACIO)
})
