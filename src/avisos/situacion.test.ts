import { expect, test } from 'vitest'
import type { ArchivoSuscripcion, UltimoAviso } from './archivos.ts'
import { situacion, type Datos } from './situacion.ts'

const enRepo = (endpoint: string | null, ultimo: UltimoAviso | null = null) => ({
  archivo: { version: 1, suscripcion: endpoint ? { endpoint, keys: { p256dh: 'p', auth: 'a' } } : null, cambiada: '2027-01-05T00:00:00.000Z' } as ArchivoSuscripcion,
  ultimo,
})
const ultimo = (resultado: UltimoAviso['resultado'], momento: string): UltimoAviso => ({ version: 1, fecha: momento.slice(0, 10), momento, resultado })
const base: Datos = { sinInstalar: false, compatible: true, permiso: 'granted', conToken: true, confirmada: 'x', local: 'x', enRepo: null }

test.each<[string, Partial<Datos>, string]>([
  ['en Safari, sin instalar', { sinInstalar: true, compatible: false }, 'sin instalar'],
  ['navegador que no los recibe', { compatible: false }, 'no compatible'],
  ['bloqueados en Configuración', { permiso: 'denied' }, 'bloqueados'],
  ['nunca activados', { permiso: 'default', confirmada: null, local: null }, 'apagados'],
  ['nunca activados y sin token', { confirmada: null, local: null, conToken: false }, 'sin token'],
  ['suscrito, pero no quedó en el repo', { confirmada: null }, 'apagados'],
  ['activos, sin señal para revisar el repo', {}, 'activos'],
  ['activos y confirmados en el repo', { enRepo: enRepo('x', ultimo('enviado', '2027-01-06T13:00:00.000Z')) }, 'activos'],
  ['iOS borró la suscripción', { local: null }, 'caidos'],
  ['iOS la cambió', { local: 'y' }, 'caidos'],
  ['Apple la dio por vencida', { enRepo: enRepo('x', ultimo('vencida', '2027-01-06T13:00:00.000Z')) }, 'caidos'],
  ['venció antes de reactivarla', { enRepo: enRepo('x', ultimo('vencida', '2027-01-04T13:00:00.000Z')) }, 'activos'],
  ['se activaron en otro teléfono', { enRepo: enRepo('otro') }, 'caidos'],
  ['se desactivaron desde otro teléfono', { enRepo: enRepo(null) }, 'caidos'],
])('%s', (_, cambios, esperada) => expect(situacion({ ...base, ...cambios })).toBe(esperada))
