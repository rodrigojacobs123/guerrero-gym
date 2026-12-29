import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { expect, test } from 'vitest'
import { calcularEstado } from '../reglas/estado.ts'
import { cuentaEl } from '../reglas/habitos.ts'
import { aDatos, cambiarActividades, confirmarDiasPrevios, marcar, puedeCambiarActividades } from './acciones.ts'
import { abrirAlmacen } from './almacen.ts'
import { juntar, repartir, sinDatos } from './archivos.ts'
import { anotar, cambiarMeta, crearHabito, leerCantidad, minimoDe, puedeAnotar, quitarHabito, renombrar, revisarHabito } from './habitos.ts'
import { compararRespaldo, crearRespaldo, leerRespaldo, restaurar } from './respaldo.ts'
import { VACIO, type Guardado } from './tipos.ts'
import { unir } from './unir.ts'

const el = (fecha: string, hora = '18:00') => new Date(`${fecha}T${hora}:00Z`)
// Miércoles 30 de diciembre; el lunes siguiente es 4 de enero.
const MIERCOLES = el('2026-12-30')
const LUNES = '2027-01-04'
const leer = { nombre: 'Leer', clase: 'hecho', dias: 4 } as const
const agua = { nombre: 'Agua', clase: 'cantidad', dias: 7, cantidad: 2, unidad: 'L' } as const
const conLeer = crearHabito(VACIO, 'leer', leer, MIERCOLES)
const conAgua = crearHabito(conLeer, 'agua', agua, MIERCOLES)
const vigencias = (g: Guardado, id = 'leer') => g.habitos[id].vigencias
const total = (g: Guardado, id: string, fecha: string) => aDatos(g).habitos!.find((h) => h.id === id)!.totales[fecha]
const cuenta = (g: Guardado, id: string, fecha: string) => cuentaEl(aDatos(g).habitos!.find((h) => h.id === id)!, fecha)

test('marcar guarda la actividad, y agregar otra conserva un solo día', () => {
  const g = marcar(VACIO, LUNES, el(LUNES), 'cardio')
  expect(aDatos(g).marcas[0].actividades).toEqual(['cardio'])
  const ambas = cambiarActividades(g, LUNES, ['cardio', 'gym', 'gym'], el(LUNES, '19:00'))
  expect(aDatos(ambas).marcas).toMatchObject([{ fecha: LUNES, actividades: ['gym', 'cardio'] }])
  expect(cambiarActividades(ambas, LUNES, [], el(LUNES, '20:00'))).toBe(ambas)
  expect(cambiarActividades(ambas, LUNES, ['cardio', 'gym'], el(LUNES, '20:00'))).toBe(ambas)
  expect(cambiarActividades(ambas, '2027-01-05', ['gym'], el('2027-01-05'))).toBe(ambas)
})

test('la actividad se corrige en su semana y la siguiente; la de una marca vieja, cuando sea y una vez', () => {
  const marca = aDatos(marcar(VACIO, LUNES, el(LUNES))).marcas[0]
  expect(puedeCambiarActividades(marca, '2027-01-17')).toBe(true)
  expect(puedeCambiarActividades(marca, '2027-01-18')).toBe(false)
  const vieja = confirmarDiasPrevios(VACIO, ['2026-12-28'], el('2026-12-29'))
  expect(aDatos(vieja).marcas[0].actividades).toBeUndefined()
  const corregida = cambiarActividades(vieja, '2026-12-28', ['cardio'], el('2027-06-01'))
  expect(aDatos(corregida).marcas[0]).toMatchObject({ actividades: ['cardio'], origen: 'inicial' })
  expect(cambiarActividades(corregida, '2026-12-28', ['gym'], el('2027-06-01', '19:00'))).toBe(corregida)
})

test('crear, cambiar y quitar valen desde el lunes siguiente, también si hoy es lunes', () => {
  expect(vigencias(conLeer)).toEqual([{ desde: LUNES, dias: 4 }])
  expect(vigencias(crearHabito(VACIO, 'leer', leer, el(LUNES)))).toEqual([{ desde: '2027-01-11', dias: 4 }])
  const cinco = cambiarMeta(conLeer, 'leer', { dias: 5 }, el('2027-01-06'))
  expect(vigencias(cinco)).toEqual([{ desde: LUNES, dias: 4 }, { desde: '2027-01-11', dias: 5 }])
  expect(vigencias(cambiarMeta(cinco, 'leer', { dias: 6 }, el('2027-01-07')))).toEqual([{ desde: LUNES, dias: 4 }, { desde: '2027-01-11', dias: 6 }])
  expect(vigencias(cambiarMeta(cinco, 'leer', { dias: 4 }, el('2027-01-07')))).toEqual([{ desde: LUNES, dias: 4 }])
  const quitado = quitarHabito(cinco, 'leer', el('2027-01-07'))
  expect(vigencias(quitado)).toEqual([{ desde: LUNES, dias: 4 }, { desde: '2027-01-11', dias: 0 }])
  expect(vigencias(cambiarMeta(quitado, 'leer', { dias: 3 }, el('2027-02-03'))).at(-1)).toEqual({ desde: '2027-02-08', dias: 3 })
})

test('el que aún no empieza se edita o se descarta sin dejar rastro', () => {
  expect(vigencias(cambiarMeta(conLeer, 'leer', { dias: 2 }, MIERCOLES))).toEqual([{ desde: LUNES, dias: 2 }])
  const descartado = quitarHabito(conLeer, 'leer', MIERCOLES)
  expect(vigencias(descartado)).toEqual([])
  expect(aDatos(descartado).habitos).toEqual([])
})

test('renombrar es inmediato y no toca las metas', () => {
  const g = renombrar(conLeer, 'leer', '  Leer   un libro ', MIERCOLES)
  expect(g.habitos.leer).toMatchObject({ nombre: 'Leer un libro', vigencias: vigencias(conLeer) })
  expect(renombrar(conAgua, 'agua', 'LEER', MIERCOLES)).toBe(conAgua)
})

test('explica qué falta y no guarda nada a medias', () => {
  const hoy = '2026-12-30'
  expect(revisarHabito(conLeer, agua, hoy)).toBeNull()
  expect(revisarHabito(conLeer, leer, hoy, 'leer')).toBeNull()
  expect(revisarHabito(quitarHabito(conLeer, 'leer', MIERCOLES), leer, hoy)).toBeNull()
  const malos: [object, RegExp][] = [
    [{ nombre: '  ' }, /nombre/], [{ nombre: 'x'.repeat(41) }, /40/], [{ nombre: ' leer ' }, /Ya tienes/],
    [{ dias: 0 }, /1 a 7/], [{ dias: 8 }, /1 a 7/], [{ dias: 2.5 }, /1 a 7/],
    [{ cantidad: undefined }, /cantidad/], [{ cantidad: 0 }, /cantidad/], [{ cantidad: 100_001 }, /cantidad/], [{ unidad: 'x'.repeat(13) }, /12/],
  ]
  for (const [cambio, mensaje] of malos) {
    const datos = { ...agua, ...cambio }
    expect(revisarHabito(conLeer, datos, hoy)).toMatch(mensaje)
    expect(crearHabito(conLeer, 'otro', datos, MIERCOLES)).toBe(conLeer)
  }
})

test('se anota hoy y ayer, solo mientras está vigente', () => {
  const hoy = el('2027-01-06')
  expect(anotar(conLeer, 'leer', '2026-12-30', 1, MIERCOLES)).toBe(conLeer)
  for (const fecha of ['2027-01-04', '2027-01-07']) expect(anotar(conLeer, 'leer', fecha, 1, hoy)).toBe(conLeer)
  const g = anotar(anotar(conLeer, 'leer', '2027-01-06', 1, hoy), 'leer', '2027-01-05', 1, hoy)
  expect(['2027-01-05', '2027-01-06'].map((f) => cuenta(g, 'leer', f))).toEqual([true, true])
  expect(anotar(g, 'leer', '2027-01-06', 1, hoy)).toBe(g)
  expect(anotar(g, 'leer', '2027-01-06', 2, hoy)).toBe(g)
  expect(cuenta(anotar(g, 'leer', '2027-01-05', 0, hoy), 'leer', '2027-01-05')).toBe(false)
})

test('el lunes se puede anotar ayer en uno que terminó el domingo, y no hoy', () => {
  const g = quitarHabito(conLeer, 'leer', el('2027-01-07'))
  expect(puedeAnotar(g, 'leer', '2027-01-10', '2027-01-11')).toBe(true)
  expect(puedeAnotar(g, 'leer', '2027-01-11', '2027-01-11')).toBe(false)
  expect(puedeAnotar(conLeer, 'leer', '2027-01-03', LUNES)).toBe(false)
})

test('lo anotado ayer no baja; lo que se le sumó hoy sí se quita', () => {
  const domingo = '2027-01-10'
  const lunes = el('2027-01-11')
  const lleno = anotar(conAgua, 'agua', domingo, 2, el(domingo))
  expect(anotar(lleno, 'agua', domingo, 1.5, lunes)).toBe(lleno)
  const medio = anotar(conAgua, 'agua', domingo, 1.5, el(domingo))
  const sumado = anotar(medio, 'agua', domingo, 2, lunes)
  expect(cuenta(sumado, 'agua', domingo)).toBe(true)
  expect(minimoDe(sumado.registros[`agua/${domingo}`], '2027-01-11')).toBe(1.5)
  const deshecho = anotar(sumado, 'agua', domingo, 1.5, el('2027-01-11', '19:00'))
  expect(total(deshecho, 'agua', domingo)).toBe(1.5)
  expect(anotar(deshecho, 'agua', domingo, 1, el('2027-01-11', '20:00'))).toBe(deshecho)
  const leido = anotar(conLeer, 'leer', domingo, 1, el(domingo))
  expect(anotar(leido, 'leer', domingo, 0, lunes)).toBe(leido)
})

test('las cantidades se guardan con 2 decimales y aceptan coma', () => {
  const g = anotar(conAgua, 'agua', LUNES, 0.1 + 0.2, el(LUNES))
  expect(total(g, 'agua', LUNES)).toBe(0.3)
  for (const malo of [-1, NaN, Infinity, 1_000_001]) expect(anotar(g, 'agua', LUNES, malo, el(LUNES))).toBe(g)
  expect(['1,5', ' 1.5 ', '30', '0.255'].map(leerCantidad)).toEqual([1.5, 1.5, 30, 0.26])
  for (const malo of ['', '0', '-1', 'dos', '1,5,5', '1e3', '100001', '0.001']) expect(leerCantidad(malo)).toBeNull()
})

const hoy6 = el('2027-01-06')
const lleno = anotar(anotar(anotar(marcar(conAgua, LUNES, el(LUNES), 'cardio'), 'agua', LUNES, 2, el(LUNES)), 'leer', '2027-01-05', 1, hoy6), 'agua', '2027-02-01', 1, el('2027-02-01'))

test('unir junta hábitos y días sin perder nada, en cualquier orden', () => {
  const copias = [
    VACIO, conLeer, conAgua, lleno, renombrar(conAgua, 'leer', 'Estudiar', hoy6), quitarHabito(conAgua, 'agua', hoy6),
    anotar(conAgua, 'leer', '2027-01-06', 1, hoy6), anotar(lleno, 'leer', '2027-01-05', 0, el('2027-01-06', '20:00')),
    restaurar(lleno, conLeer, el('2027-02-02')),
  ]
  for (const a of copias) for (const b of copias) {
    const juntas = unir(a, b)
    expect(juntas).toEqual(unir(b, a))
    expect(unir(juntas, b)).toEqual(juntas)
    for (const c of copias) expect(unir(juntas, c)).toEqual(unir(a, unir(b, c)))
  }
  expect(cuenta(unir(copias[7], lleno), 'leer', '2027-01-05')).toBe(false)
  expect(unir(lleno, copias[8]).registros).toEqual({})
})

test('se reparten en archivos nuevos y regresan iguales; sin hábitos no se crea ninguno', () => {
  const archivos = repartir(lleno)
  expect(Object.keys(archivos).sort()).toEqual(['datos/habitos.json', 'datos/habitos/2027-01.json', 'datos/habitos/2027-02.json', 'datos/marcas.json'])
  expect(juntar(JSON.parse(JSON.stringify(archivos)))).toEqual(lleno)
  expect(Object.keys(repartir(marcar(VACIO, LUNES, el(LUNES))))).toEqual(['datos/marcas.json'])
  expect((archivos['datos/marcas.json'] as { version: number }).version).toBe(1)
  for (const ruta of Object.keys(archivos)) expect(juntar({ [ruta]: sinDatos(ruta) })).toEqual(VACIO)
})

test('rechaza hábitos y días mal formados', () => {
  const cambiada = MIERCOLES.toISOString()
  const bueno = { nombre: 'Leer', clase: 'hecho', vigencias: [{ desde: LUNES, dias: 4 }], cambiada }
  for (const malo of [{ nombre: 5 }, { clase: 'otra' }, { vigencias: {} }, { vigencias: [{ desde: 'lunes', dias: 4 }] }, { vigencias: [{ desde: LUNES, dias: 9 }] },
    { vigencias: [{ desde: LUNES, dias: 4, cantidad: '2' }] }, { cambiada: 'ayer' }])
    expect(() => juntar({ 'datos/habitos.json': { version: 1, habitos: { a: { ...bueno, ...malo } } } })).toThrow('datos/habitos.json está dañado')
  const dia = { total: 1, firme: 0, tocadoEl: LUNES, cambiada }
  for (const [clave, malo] of [['a', {}], ['a/ayer', {}], [`a/${LUNES}`, { total: '1' }], [`a/${LUNES}`, { firme: null }], [`a/${LUNES}`, { tocadoEl: 3 }], [`a/${LUNES}`, { cambiada: 0 }]] as const)
    expect(() => juntar({ 'datos/habitos/2027-01.json': { version: 1, registros: { [clave]: { ...dia, ...malo } } } })).toThrow('está dañado')
})

test('un teléfono con datos de antes abre igual y sin escribir nada', async () => {
  const { habitos: _, registros: __, ...viejo } = confirmarDiasPrevios(VACIO, ['2026-12-28'], el('2026-12-29'))
  const almacen = await abrirAlmacen('de-antes')
  const bd = await openDB('de-antes', 1)
  await bd.put('datos', viejo, 'guardado')
  expect(await almacen.leer()).toEqual({ ...viejo, habitos: {}, registros: {} })
  await almacen.cambiar((g) => g)
  expect(await bd.get('datos', 'guardado')).toEqual(viejo)
  bd.close()
})

test('el respaldo lleva los hábitos, uno viejo se restaura y la comparación los cuenta', () => {
  const ahora = el('2027-02-02')
  expect(leerRespaldo(crearRespaldo(lleno, ahora).texto).guardado).toEqual(lleno)
  const viejo = leerRespaldo(crearRespaldo(marcar(VACIO, LUNES, el(LUNES)), ahora).texto).guardado
  expect(compararRespaldo(lleno, viejo, ahora).habitos).toEqual({ pierde: 2, agrega: 0, cambian: 2 })
  expect(compararRespaldo(viejo, lleno, ahora).habitos).toEqual({ pierde: 0, agrega: 2, cambian: 2 })
  expect(compararRespaldo(lleno, lleno, ahora).habitos).toEqual({ pierde: 0, agrega: 0, cambian: 0 })
  const restaurado = restaurar(lleno, viejo, ahora)
  expect(calcularEstado(aDatos(restaurado), ahora)).toEqual(calcularEstado(aDatos(viejo), ahora))
})
