import { expect, test } from 'vitest'
import { diasEntre, fechaMexico, lunesDe, sumarDias } from './fechas.ts'

test('el día es el de México, no el del reloj del teléfono', () => {
  expect(fechaMexico(new Date('2026-12-29T05:30:00Z'))).toBe('2026-12-28') // 23:30 en México
  expect(fechaMexico(new Date('2026-12-29T06:00:00Z'))).toBe('2026-12-29')
})

test('las cuentas cruzan mes y año', () => {
  expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
  expect(diasEntre('2026-12-28', '2027-01-04')).toBe(7)
  expect(lunesDe('2027-01-03')).toBe('2026-12-28')
  expect(lunesDe('2026-12-28')).toBe('2026-12-28')
})
