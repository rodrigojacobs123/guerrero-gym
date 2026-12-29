import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { fusionar } from '../excel/fusionar.ts'
import { serie } from '../reglas/ayudas-pruebas.ts'
import { calcularEstado } from '../reglas/estado.ts'
import { aDatos, asignarZona, cambiarActividades, confirmarDiasPrevios, marcar } from './acciones.ts'
import { abrirAlmacen } from './almacen.ts'
import { crearGitHubFalso, TOKEN_FALSO } from './github-falso.ts'
import { crearRepo } from './github.ts'
import { compararRespaldo, crearRespaldo, leerRespaldo, restaurar } from './respaldo.ts'
import { conectarRepo, sincronizar } from './sincronizar.ts'
import { VACIO, type Guardado } from './tipos.ts'
import { unir } from './unir.ts'

const el = (fecha: string) => new Date(`${fecha}T18:00:00Z`)
const con = (g: Guardado, exportado: string, ...fechas: string[]): Guardado => ({
  ...g, historial: fusionar(g.historial, { exportado, series: fechas.map((f) => serie(f, 60, 8)) }).historial,
})
const viejo = con(asignarZona(marcar(confirmarDiasPrevios(VACIO, ['2026-12-28'], el('2026-12-29')), '2026-12-29', el('2026-12-29')), 'Press', 'pecho', el('2026-12-29')),
  '2026-12-29T20:00:00', '2026-12-28')
const nuevo = con(asignarZona(marcar(marcar(viejo, '2027-01-04', el('2027-01-04')), '2027-01-05', el('2027-01-05')), 'Press', 'hombros', el('2027-01-05')),
  '2027-01-05T20:00:00', '2027-01-04', '2027-01-05')
const pasarPorArchivo = (g: Guardado) => leerRespaldo(crearRespaldo(g, el('2027-01-10')).texto).guardado
const estado = (g: Guardado) => calcularEstado(aDatos(g), el('2027-01-10'))
const fechas = (g: Guardado) => aDatos(g).marcas.map((m) => m.fecha)

let numero = 0
async function telefonoCon(g: Guardado) {
  const almacen = await abrirAlmacen(`respaldo-${numero++}`)
  await almacen.cambiar(() => g)
  return almacen
}
/** Un repo con los datos nuevos y un teléfono que acaba de restaurar el respaldo viejo. */
async function restaurado(respaldo = viejo) {
  const github = crearGitHubFalso()
  const repo = crearRepo(TOKEN_FALSO, github.pedir)
  const telefono = await telefonoCon(nuevo)
  await sincronizar(telefono, repo)
  await telefono.cambiar((g) => restaurar(g, respaldo, el('2027-01-10')))
  return { github, repo, telefono }
}

test('el respaldo lleva todo y al leerlo sale igual', () => {
  const { nombre, texto } = crearRespaldo(nuevo, new Date('2027-01-11T03:00:00Z')) // 21:00 del día 10 en México
  expect(nombre).toBe('guerrero-2027-01-10.json')
  expect(leerRespaldo(texto)).toEqual({ guardado: nuevo, creado: '2027-01-11T03:00:00.000Z' })
  expect(pasarPorArchivo(VACIO)).toEqual(VACIO)
})

test('restaurar un respaldo recién hecho no cambia nada del estado', () => {
  expect(estado(restaurar(nuevo, pasarPorArchivo(nuevo), el('2027-01-10')))).toEqual(estado(nuevo))
})

test('restaurar uno viejo y sincronizar deja el repo igual al respaldo, y repetir no cambia nada', async () => {
  const { repo, telefono } = await restaurado()
  await sincronizar(telefono, repo)
  expect(fechas(await telefono.leer())).toEqual(['2026-12-28', '2026-12-29'])
  expect(await sincronizar(telefono, repo)).toEqual({ subidos: [], recibidos: [] })
  const otro = await telefonoCon(VACIO)
  await sincronizar(otro, repo)
  expect(estado(await otro.leer())).toEqual(estado(viejo))
})

test('restaurar un respaldo vacío también vacía los archivos del repo', async () => {
  const { github, repo, telefono } = await restaurado(VACIO)
  await sincronizar(telefono, repo)
  expect(github.ver('datos/marcas.json').marcas).toEqual({})
  expect(github.ver('datos/zonas.json').zonas).toEqual({})
  expect(github.ver('datos/entrenamientos/2027-01.json').dias).toEqual({})
  expect(await sincronizar(telefono, repo)).toEqual({ subidos: [], recibidos: [] })
  expect(fechas(await telefono.leer())).toEqual([])
})

test('si la subida se corta después de cualquier archivo, al reintentar queda igual', async () => {
  for (const respaldo of [viejo, VACIO]) {
    let cortes = 0
    for (let corte = 0; ; corte++) {
      const { github, repo, telefono } = await restaurado(respaldo)
      let escritos = 0
      const cortado: typeof fetch = async (url, o) => {
        if (o?.method === 'PUT' && escritos++ === corte) throw new TypeError('Load failed')
        return github.pedir(url, o)
      }
      const termino = await sincronizar(telefono, crearRepo(TOKEN_FALSO, cortado)).then(() => true, () => false)
      if (termino) break
      cortes++
      await sincronizar(telefono, repo)
      expect(estado(await telefono.leer())).toEqual(estado(respaldo))
      expect(github.ver('datos/exports.json').restaurado).toBe(el('2027-01-10').toISOString())
      expect(await sincronizar(telefono, repo)).toEqual({ subidos: [], recibidos: [] })
    }
    expect(cortes).toBeGreaterThanOrEqual(4)
  }
})

test('después de restaurar, los cambios nuevos se siguen uniendo', async () => {
  const { repo, telefono } = await restaurado()
  await sincronizar(telefono, repo)
  await telefono.cambiar((g) => marcar(g, '2027-01-10', el('2027-01-10')))
  await sincronizar(telefono, repo)
  expect(fechas(await telefono.leer())).toEqual(['2026-12-28', '2026-12-29', '2027-01-10'])
})

test('unir da lo mismo en cualquier orden, también con restauraciones', () => {
  const una = restaurar(nuevo, viejo, el('2027-01-10'))
  const otra = restaurar(una, nuevo, el('2027-01-11'))
  const copias = [VACIO, viejo, nuevo, una, marcar(una, '2027-01-10', el('2027-01-10')), otra]
  for (const a of copias) for (const b of copias) {
    const juntas = unir(a, b)
    expect(juntas).toEqual(unir(b, a))
    expect(unir(juntas, b)).toEqual(juntas)
    for (const c of copias) expect(unir(juntas, c)).toEqual(unir(a, unir(b, c)))
  }
  expect(fechas(unir(nuevo, una))).toEqual(['2026-12-28', '2026-12-29'])
})

test('la fecha de restauración siempre avanza, aunque el reloj vaya atrasado', () => {
  const primera = restaurar(nuevo, viejo, el('2027-01-10'))
  expect(restaurar(primera, nuevo, el('2027-01-01')).restaurado! > primera.restaurado!).toBe(true)
  expect(restaurar(viejo, primera, el('2027-01-01')).restaurado! > primera.restaurado!).toBe(true)
})

test('al conectar un teléfono por primera vez se une: no borra lo del repo ni lo marcado antes', async () => {
  const github = crearGitHubFalso()
  const repo = crearRepo(TOKEN_FALSO, github.pedir)
  await sincronizar(await telefonoCon(nuevo), repo)
  const conRespaldo = await telefonoCon(restaurar(VACIO, viejo, el('2027-01-10')))
  await conectarRepo(conRespaldo, repo)
  expect(fechas(await conRespaldo.leer())).toEqual(fechas(nuevo))

  const { repo: otroRepo, telefono } = await restaurado()
  await sincronizar(telefono, otroRepo)
  const reinstalado = await telefonoCon(marcar(VACIO, '2027-01-10', el('2027-01-10')))
  await conectarRepo(reinstalado, otroRepo)
  expect(fechas(await reinstalado.leer())).toEqual(['2026-12-28', '2026-12-29', '2027-01-10'])
})

test('la comparación nombra lo que se pierde y lo que vuelve', () => {
  expect(compararRespaldo(nuevo, viejo, el('2027-01-10'))).toEqual({
    marcas: { pierde: ['2027-01-04', '2027-01-05'], agrega: [], cambia: [] },
    entrenamientos: { pierde: ['2027-01-04', '2027-01-05'], agrega: [], cambia: [] },
    zonas: 1,
    habitos: { pierde: 0, agrega: 0, cambian: 0 },
    forma: { antes: 1, ahora: 1 },
  })
  expect(compararRespaldo(viejo, nuevo, el('2027-01-10')).marcas).toEqual({ pierde: [], agrega: ['2027-01-04', '2027-01-05'], cambia: [] })
  const conCardio = cambiarActividades(nuevo, '2027-01-04', ['cardio'], el('2027-01-06'))
  expect(compararRespaldo(conCardio, nuevo, el('2027-01-10')).marcas).toEqual({ pierde: [], agrega: [], cambia: ['2027-01-04'] })
  const otraSerie = { ...nuevo, historial: fusionar(nuevo.historial, { exportado: '2027-01-06T20:00:00', series: [serie('2027-01-05', 70, 8)] }).historial }
  expect(compararRespaldo(nuevo, otraSerie, el('2027-01-10')).entrenamientos.cambia).toEqual(['2027-01-05'])
})

test('explica por qué un archivo no sirve', () => {
  const bueno = crearRespaldo(nuevo, el('2027-01-10')).texto
  const cambiar = (cambio: (r: any) => void) => {
    const r = JSON.parse(bueno)
    cambio(r)
    return JSON.stringify(r)
  }
  for (const ajeno of ['', 'hola', '[]', 'null', '{"marcas":{}}']) expect(() => leerRespaldo(ajeno)).toThrow('Ese archivo no es un respaldo de Guerrero.')
  const danado = 'Ese respaldo está dañado o incompleto. No cambié nada.'
  expect(() => leerRespaldo(bueno.slice(0, -40))).toThrow(danado)
  expect(() => leerRespaldo(cambiar((r) => delete r.archivos))).toThrow(danado)
  expect(() => leerRespaldo(cambiar((r) => (r.archivos['datos/marcas.json'].marcas['2027-01-04'].cambiada = 5)))).toThrow(danado)
  expect(() => leerRespaldo(cambiar((r) => (r.archivos['datos/entrenamientos/2027-01.json'].dias['2027-01-04'] = {})))).toThrow(danado)
  expect(() => leerRespaldo(cambiar((r) => (r.creado = 'ayer')))).toThrow(danado)
  const masNueva = 'Ese respaldo es de una versión más nueva de la app. Actualízala para restaurarlo.'
  expect(() => leerRespaldo(cambiar((r) => (r.version = 2)))).toThrow(masNueva)
  expect(() => leerRespaldo(cambiar((r) => (r.archivos['datos/marcas.json'].version = 2)))).toThrow(masNueva)
})
