import { expect, test, vi } from 'vitest'
import { crearLlaves, type Entorno } from './llaves-avisos.ts'

const PRIVADA = 'privada-inventada'
const entorno = (cambios: Partial<Entorno> = {}) => {
  const dicho: string[] = []
  const e = {
    generar: () => ({ publicKey: 'publica-inventada', privateKey: PRIVADA }),
    publicaActual: () => '',
    secretos: () => ['OTRO'],
    guardarSecreto: vi.fn(),
    escribirPublica: vi.fn(),
    decir: (t: string) => void dicho.push(t),
    ...cambios,
  }
  return { e, dicho }
}

test('manda la privada a GitHub, escribe la pública y no imprime la privada', () => {
  const { e, dicho } = entorno()
  crearLlaves(e)
  expect(e.guardarSecreto).toHaveBeenCalledWith(PRIVADA)
  expect(e.escribirPublica).toHaveBeenCalledWith('publica-inventada')
  expect(dicho.join()).not.toContain(PRIVADA)
})

test.each([
  ['en la app', { publicaActual: () => 'ya-hay' }],
  ['en GitHub', { secretos: () => ['LLAVE_PRIVADA_AVISOS'] }],
])('si ya hay una llave %s se detiene: cambiarla apagaría los avisos activos', (_, cambios) => {
  const { e } = entorno(cambios)
  expect(() => crearLlaves(e)).toThrow('Ya hay una llave')
  expect(e.guardarSecreto).not.toHaveBeenCalled()
  expect(e.escribirPublica).not.toHaveBeenCalled()
})

test('si GitHub no la acepta, no escribe la pública', () => {
  const { e } = entorno({ guardarSecreto: () => { throw new Error('sin conexión') } })
  expect(() => crearLlaves(e)).toThrow('sin conexión')
  expect(e.escribirPublica).not.toHaveBeenCalled()
})
