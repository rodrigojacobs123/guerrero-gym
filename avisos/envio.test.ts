import { beforeEach, expect, test, vi } from 'vitest'
import { crearGitHubFalso, TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { crearRepo } from '../src/datos/github.ts'
import { mensaje, recordar, siguientePaso, type Entorno } from './envio.ts'

const mexico = (dia: string, hora: string) => new Date(`${dia}T${hora}-06:00`)
const MARTES = '2027-01-05'
const ultimo = (fecha: string, resultado: 'enviado' | 'sin aviso' | 'vencida' | 'fallo') =>
  ({ version: 1 as const, fecha, momento: `${fecha}T13:00:00.000Z`, resultado })
const MIN = 60_000

test.each([
  ['6:17, espera', '06:17:00', ultimo('2027-01-04', 'enviado'), { paso: 'esperar', ms: 43 * MIN }],
  ['6:59:30, espera', '06:59:30', null, { paso: 'esperar', ms: 30_000 }],
  ['7:00', '07:00:00', ultimo('2027-01-04', 'enviado'), { paso: 'decidir' }],
  ['tarde, pero útil', '08:40:00', null, { paso: 'decidir' }],
  ['demasiado tarde', '10:00:00', null, { paso: 'terminar' }],
  ['ya se envió hoy', '07:12:00', ultimo(MARTES, 'enviado'), { paso: 'terminar' }],
  ['venció hoy', '07:12:00', ultimo(MARTES, 'vencida'), { paso: 'terminar' }],
  ['falló hoy', '07:12:00', ultimo(MARTES, 'fallo'), { paso: 'decidir' }],
  ['no tocaba hoy', '07:12:00', ultimo(MARTES, 'sin aviso'), { paso: 'decidir' }],
] as const)('siguiente paso: %s', (_, hora, previo, esperado) => {
  expect(siguientePaso({ ahora: mexico(MARTES, hora), ultimo: previo })).toEqual(esperado)
})

test('el mensaje sigue el formato que iOS muestra sin código', () => {
  expect(JSON.parse(mensaje({ titulo: 'Sube tu Excel', cuerpo: 'Hola', ir: 'subir' }))).toEqual({
    web_push: 8030,
    notification: { title: 'Sube tu Excel', body: 'Hola', lang: 'es-MX', navigate: 'https://rodrigojacobs123.github.io/guerrero-gym/?ir=subir' },
  })
})

const DIRECCION = 'https://web.push.apple.com/direccion-secreta'
const suscripcion = { endpoint: DIRECCION, keys: { p256dh: 'p', auth: 'a' } }
let github: ReturnType<typeof crearGitHubFalso>
let reloj: Date
let dicho: string[]
let enviados: string[]

const marcar = (...dias: string[]) => github.poner('datos/marcas.json', { version: 1, marcas: Object.fromEntries(dias.map((fecha) =>
  [fecha, { fecha, creadaEl: fecha, origen: 'boton', borrada: false, cambiada: `${fecha}T20:00:00.000Z` }])) })

const entorno = (cambios: Partial<Entorno> = {}): Entorno => ({
  repo: crearRepo(TOKEN_FALSO, github.pedir),
  ahora: () => reloj,
  dormir: async (ms) => void (reloj = new Date(reloj.getTime() + ms)),
  enviar: async (_, texto) => (enviados.push(texto), 201),
  decir: (texto) => void dicho.push(texto),
  prueba: false,
  ...cambios,
})

beforeEach(() => {
  github = crearGitHubFalso()
  github.poner('avisos/suscripcion.json', { version: 1, suscripcion, cambiada: '2027-01-01T00:00:00.000Z' })
  marcar('2027-01-04')
  reloj = mexico(MARTES, '06:17:00')
  dicho = []
  enviados = []
})

test('espera a las 7:00, envía una vez y lo anota', async () => {
  expect(await recordar(entorno())).toBe(true)
  expect(reloj).toEqual(mexico(MARTES, '07:00:00'))
  expect(enviados).toHaveLength(1)
  expect(github.ver('avisos/ultimo.json')).toEqual({ version: 1, fecha: MARTES, momento: reloj.toISOString(), resultado: 'enviado' })
  reloj = mexico(MARTES, '07:12:00')
  expect(await recordar(entorno())).toBe(true)
  expect(enviados).toHaveLength(1)
})

test('si marca mientras la tarea espera, no recibe nada', async () => {
  const dormir = async (ms: number) => {
    reloj = new Date(reloj.getTime() + ms)
    marcar('2027-01-04', MARTES)
  }
  expect(await recordar(entorno({ dormir }))).toBe(true)
  expect(enviados).toEqual([])
  expect(github.ver('avisos/ultimo.json').resultado).toBe('sin aviso')
})

test('si hoy no toca, termina sin esperar', async () => {
  marcar('2027-01-04', MARTES)
  const dormir = vi.fn()
  expect(await recordar(entorno({ dormir }))).toBe(true)
  expect(dormir).not.toHaveBeenCalled()
  expect(github.archivos.has('avisos/ultimo.json')).toBe(false)
})

test.each([
  ['nunca se activaron', () => github.archivos.delete('avisos/suscripcion.json')],
  ['se desactivaron', () => github.poner('avisos/suscripcion.json', { version: 1, suscripcion: null, cambiada: '2027-01-01T00:00:00.000Z' })],
])('sin suscripción (%s) termina sin esperar', async (_, preparar) => {
  preparar()
  const dormir = vi.fn()
  expect(await recordar(entorno({ dormir }))).toBe(true)
  expect(dormir).not.toHaveBeenCalled()
})

test('sin marcas todavía, avisa con 0 días', async () => {
  github.archivos.delete('datos/marcas.json')
  await recordar(entorno())
  expect(JSON.parse(enviados[0]).notification.body).toBe('Llevas 0 de 5 esta semana.')
})

test.each([404, 410])('si Apple responde %i, la suscripción venció: no reintenta ni lo intenta otro día', async (estado) => {
  reloj = mexico(MARTES, '07:00:00')
  const enviar = vi.fn(async () => estado)
  expect(await recordar(entorno({ enviar }))).toBe(true)
  expect(enviar).toHaveBeenCalledTimes(1)
  expect(github.ver('avisos/ultimo.json').resultado).toBe('vencida')
  reloj = mexico('2027-01-06', '07:00:00')
  await recordar(entorno({ enviar }))
  expect(enviar).toHaveBeenCalledTimes(1)
})

test('al reactivarlos después de vencer, vuelve a enviar', async () => {
  github.poner('avisos/ultimo.json', ultimo('2027-01-04', 'vencida'))
  github.poner('avisos/suscripcion.json', { version: 1, suscripcion, cambiada: '2027-01-04T20:00:00.000Z' })
  await recordar(entorno())
  expect(enviados).toHaveLength(1)
})

test.each([
  ['error de Apple', async () => 500],
  ['sin red', async () => { throw new Error(`no conecta con ${DIRECCION}`) }],
])('%s: tres intentos, avisa que falló y no enseña la dirección', async (_, respuesta) => {
  reloj = mexico(MARTES, '07:00:00')
  const enviar = vi.fn(respuesta)
  expect(await recordar(entorno({ enviar }))).toBe(false)
  expect(enviar).toHaveBeenCalledTimes(3)
  expect(github.ver('avisos/ultimo.json').resultado).toBe('fallo')
  expect(dicho.join()).not.toContain('direccion-secreta')
})

test('una llave rechazada no se reintenta', async () => {
  reloj = mexico(MARTES, '07:00:00')
  const enviar = vi.fn(async () => 403)
  expect(await recordar(entorno({ enviar }))).toBe(false)
  expect(enviar).toHaveBeenCalledTimes(1)
})

test('si el teléfono guarda al mismo tiempo, vuelve a intentar la nota: sin ella habría un aviso doble', async () => {
  reloj = mexico(MARTES, '07:00:00')
  github.poner('avisos/ultimo.json', ultimo('2027-01-04', 'enviado'))
  let veces = 0
  github.antesDeEscribir = (ruta) => {
    if (ruta === 'avisos/ultimo.json' && veces++ === 0) github.poner(ruta, ultimo('2027-01-03', 'enviado'))
  }
  expect(await recordar(entorno())).toBe(true)
  expect(github.ver('avisos/ultimo.json')).toMatchObject({ fecha: MARTES, resultado: 'enviado' })
})

test('la prueba envía a cualquier hora y no cuenta como el aviso del día', async () => {
  reloj = mexico(MARTES, '18:00:00')
  expect(await recordar(entorno({ prueba: true }))).toBe(true)
  expect(JSON.parse(enviados[0]).notification.title).toBe('Prueba de Guerrero')
  expect(github.archivos.has('avisos/ultimo.json')).toBe(false)
})

test('la prueba sin suscripción falla y lo dice', async () => {
  github.archivos.delete('avisos/suscripcion.json')
  expect(await recordar(entorno({ prueba: true }))).toBe(false)
  expect(dicho.join()).toContain('Activa los recordatorios')
})
