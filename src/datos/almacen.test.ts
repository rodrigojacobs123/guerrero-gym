import 'fake-indexeddb/auto'
import { expect, test, vi } from 'vitest'
import { aDatos, marcar } from './acciones.ts'
import { abrirAlmacen } from './almacen.ts'
import { VACIO } from './tipos.ts'

const lunes = new Date('2027-01-04T18:00:00Z')

test('empieza vacío', async () => {
  expect(await (await abrirAlmacen('nuevo')).leer()).toEqual(VACIO)
})

test('dos cambios al mismo tiempo no se pisan y sobreviven al cerrar', async () => {
  const a = await abrirAlmacen('prueba')
  await Promise.all([a.cambiar((g) => marcar(g, '2027-01-03', lunes)), a.cambiar((g) => marcar(g, '2027-01-04', lunes))])
  expect(aDatos(await (await abrirAlmacen('prueba')).leer()).marcas).toHaveLength(2)
})

test('si el cambio falla, no se guarda nada', async () => {
  const a = await abrirAlmacen('falla')
  await expect(a.cambiar(() => { throw new Error('no') })).rejects.toThrow('no')
  expect(await a.leer()).toEqual(VACIO)
})

test('iOS puede cortar la conexión en segundo plano: se vuelve a abrir sola', async () => {
  const conexiones: IDBDatabase[] = []
  const original = indexedDB.open.bind(indexedDB)
  const espia = vi.spyOn(indexedDB, 'open').mockImplementation((...datos) => {
    const pedido = original(...datos)
    pedido.addEventListener('success', () => conexiones.push(pedido.result))
    return pedido
  })
  const a = await abrirAlmacen('cortada')
  conexiones.at(-1)!.close()
  await a.cambiar((g) => marcar(g, '2027-01-04', lunes))
  expect(aDatos(await a.leer()).marcas).toHaveLength(1)
  espia.mockRestore()
})

test('guarda y quita el token, aparte de los datos', async () => {
  const a = await abrirAlmacen('token')
  expect(await a.leerToken()).toBeNull()
  await a.guardarToken('secreto-de-prueba')
  expect(await a.leerToken()).toBe('secreto-de-prueba')
  expect(JSON.stringify(await a.leer())).not.toContain('secreto')
  await a.guardarToken(null)
  expect(await a.leerToken()).toBeNull()
})

test('guarda el arte con su versión', async () => {
  const a = await abrirAlmacen('arte')
  expect(await a.leerArte('forma1/pelo.png')).toBeNull()
  await a.guardarArte([{ ruta: 'forma1/pelo.png', sha: 'abc', archivo: new Blob(['pelo'], { type: 'image/png' }) }])
  const guardado = (await a.leerArte('forma1/pelo.png'))!
  expect([guardado.sha, guardado.archivo.type, await guardado.archivo.text()]).toEqual(['abc', 'image/png', 'pelo'])
})

test('si iOS corta la base a media escritura, repite el cambio', async () => {
  const a = await abrirAlmacen('cortada a medias')
  const real = IDBObjectStore.prototype.put
  let cortes = 1
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...datos) {
    const pedido = real.apply(this, datos)
    if (cortes-- > 0) this.transaction.abort()
    return pedido
  })
  await a.cambiar((g) => marcar(g, '2027-01-04', lunes))
  vi.restoreAllMocks()
  expect(aDatos(await a.leer()).marcas).toHaveLength(1)
})

test('recuerda la última cinemática vista, sin retroceder ni tocar los datos', async () => {
  const a = await abrirAlmacen('cinematica')
  expect(await a.leerCinematicaVista()).toBe(1)
  await a.guardarCinematicaVista(3)
  await a.guardarCinematicaVista(2)
  await a.cambiar((g) => marcar(g, '2027-01-04', lunes))
  const otra = await abrirAlmacen('cinematica')
  expect(await otra.leerCinematicaVista()).toBe(3)
  expect(aDatos(await otra.leer()).marcas).toHaveLength(1)
})

test('la cinemática vista puede bajar cuando la forma se ganó por error', async () => {
  const a = await abrirAlmacen('cinematica corregida')
  await a.guardarCinematicaVista(3)
  await a.fijarCinematicaVista(2)
  expect(await a.leerCinematicaVista()).toBe(2)
})

test('recuerda qué suscripción de avisos quedó confirmada', async () => {
  const a = await abrirAlmacen('avisos')
  expect(await a.leerAvisosActivos()).toBeNull()
  await a.guardarAvisosActivos('https://web.push.apple.com/x')
  expect(await (await abrirAlmacen('avisos')).leerAvisosActivos()).toBe('https://web.push.apple.com/x')
  await a.guardarAvisosActivos(null)
  expect(await a.leerAvisosActivos()).toBeNull()
})
