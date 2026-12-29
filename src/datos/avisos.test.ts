import { expect, test } from 'vitest'
import { guardarSuscripcion, leerAvisos } from './avisos.ts'
import { crearGitHubFalso, TOKEN_FALSO } from './github-falso.ts'
import { crearRepo } from './github.ts'

const suscripcion = { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'p', auth: 'a' } }
const ahora = new Date('2027-01-05T18:00:00Z')

test('guarda, lee y borra la suscripción sin tocar los datos', async () => {
  const github = crearGitHubFalso()
  github.poner('datos/marcas.json', { version: 1, marcas: {} })
  const repo = crearRepo(TOKEN_FALSO, github.pedir)
  expect(await leerAvisos(repo)).toEqual({ archivo: null, ultimo: null })
  await guardarSuscripcion(repo, suscripcion, ahora)
  expect(await leerAvisos(repo)).toEqual({ archivo: { version: 1, suscripcion, cambiada: ahora.toISOString() }, ultimo: null })
  await guardarSuscripcion(repo, null, ahora)
  expect(github.ver('avisos/suscripcion.json').suscripcion).toBeNull()
  expect(github.ver('datos/marcas.json')).toEqual({ version: 1, marcas: {} })
})

test('si la app sincroniza al mismo tiempo, vuelve a intentarlo', async () => {
  const github = crearGitHubFalso()
  let veces = 0
  github.antesDeEscribir = (ruta) => void (veces++ === 0 && github.poner(ruta, { version: 1, suscripcion: null, cambiada: '2027-01-01T00:00:00.000Z' }))
  await guardarSuscripcion(crearRepo(TOKEN_FALSO, github.pedir), suscripcion, ahora)
  expect(github.ver('avisos/suscripcion.json').suscripcion).toEqual(suscripcion)
})
