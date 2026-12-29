import { expect, test } from '@playwright/test'
import { crearHabito } from '../src/datos/habitos.ts'
import { abrirApp, conDias, enMexico, sembrar, sinEspacio, hacerEjercicio } from './app'
import { anotados, conHabitos } from './datos'

const hoyFui = 'Hoy hice ejercicio'

test('marcar hoy llena el día, sube el aura y sobrevive a recargar; deshacer lo regresa', async ({ page }) => {
  const errores = await abrirApp(page)
  await expect(page.getByText('0/5')).toBeVisible()
  const aura = () => page.evaluate(() => window.guerrero!.auraActual())
  await expect.poll(aura).toBeCloseTo(0.2, 5)
  await hacerEjercicio(page)
  await expect(page.getByText('Hecho')).toBeVisible()
  await expect(page.getByText('1/5')).toBeVisible()
  await expect(page.getByRole('listitem', { name: 'lunes 4 de enero, marcado' })).toBeVisible()
  await expect.poll(aura, { timeout: 8000 }).toBeCloseTo(0.25, 5)
  await page.reload()
  await expect(page.getByText('1/5')).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByText('0/5')).toBeVisible()
  await expect(page.getByRole('button', { name: hoyFui })).toBeVisible()
  expect(errores).toEqual([])
})

test('al pasar la medianoche ofrece el día nuevo sin recargar', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-05', '23:59:00'), datos: conDias('2027-01-04') })
  await hacerEjercicio(page)
  await expect(page.getByText('2/5')).toBeVisible()
  await page.clock.fastForward('02:00')
  await expect(page.getByRole('button', { name: hoyFui })).toBeVisible()
  await expect(page.getByRole('button', { name: /Marcar ayer/ })).toHaveCount(0)
})

test('marcar ayer solo aparece si ayer está sin marcar, y se puede corregir el mismo día', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-06') })
  await hacerEjercicio(page, 'Gym', 'Marcar ayer, martes')
  await expect(page.getByText('1/5')).toBeVisible()
  await page.getByRole('button', { name: 'Quitar ayer, martes' }).click()
  await expect(page.getByText('0/5')).toBeVisible()
})

test('el lunes avisa si falta el domingo para cumplir la semana pasada', async ({ page }) => {
  await abrirApp(page, { datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31') })
  await expect(page.getByText('Te falta 1 día para cumplir la semana pasada. Marca el domingo hoy, si lo hiciste.')).toBeVisible()
  await hacerEjercicio(page, 'Gym', 'Marcar ayer, domingo')
  await expect(page.getByText('Te falta 1 día')).toHaveCount(0)
  await expect(page.getByText('1 semana de racha')).toBeVisible()
  await expect(page.getByText('1 de 4 puntos para Chispa')).toBeVisible()
})

for (const [width, height] of [[375, 667], [393, 852]]) {
  test(`todo cabe y se alcanza con el pulgar en ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await abrirApp(page, { datos: conDias('2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31') })
    for (const boton of await page.getByRole('button').all()) {
      const caja = (await boton.boundingBox())!
      expect(caja.height).toBeGreaterThanOrEqual(48)
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(width)
      expect(caja.y + caja.height).toBeLessThanOrEqual(height)
    }
    expect((await page.getByRole('button', { name: hoyFui }).boundingBox())!.y).toBeGreaterThan(height / 2)
    expect((await page.locator('canvas').boundingBox())!.height).toBeGreaterThan(height * 0.32)
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, height])
  })
}

test('sin arte, el botón y los datos funcionan', async ({ page }) => {
  await abrirApp(page, { arte: false })
  await expect(page.getByText('Aún no está el arte de tu guerrero.')).toBeVisible()
  await hacerEjercicio(page)
  await expect(page.getByText('1/5')).toBeVisible()
})

test('la isla dinámica no tapa al guerrero ni el nombre de la forma', async ({ page }) => {
  await abrirApp(page)
  await page.addStyleTag({ content: ':root { --seguro-arriba: 59px !important; --seguro-abajo: 34px !important }' })
  await expect.poll(async () => (await page.locator('canvas').boundingBox())!.y).toBeGreaterThanOrEqual(59)
  expect((await page.getByRole('heading', { name: 'Despertar' }).boundingBox())!.y).toBeGreaterThanOrEqual(59)
  const barra = (await page.getByRole('button', { name: 'Calendario' }).boundingBox())!
  expect(barra.y + barra.height).toBeLessThanOrEqual(852 - 34)
})

test('si no se puede guardar la marca, lo dice en vez de quedarse callado', async ({ page }) => {
  await abrirApp(page)
  await sinEspacio(page)
  await hacerEjercicio(page)
  await expect(page.getByRole('alert')).toContainText('No pude guardar ese cambio')
  await expect(page.getByRole('button', { name: 'Hoy hice ejercicio' })).toBeVisible()
})

test('se elige la actividad, se agrega otra y el día cuenta una sola vez', async ({ page }) => {
  await abrirApp(page)
  await page.getByRole('button', { name: hoyFui }).click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('0/5')).toBeVisible()
  await hacerEjercicio(page, 'Cardio')
  await expect(page.getByText('Hecho: cardio')).toBeVisible()
  await hacerEjercicio(page, 'Gym', 'Agregar')
  await expect(page.getByText('Hecho: gym y cardio')).toBeVisible()
  await expect(page.getByText('1/5')).toBeVisible()
  await page.getByRole('button', { name: 'Agregar' }).click()
  await expect(page.getByRole('button', { name: 'Gym', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Otro deporte' }).click()
  await expect(page.getByText('Hecho: gym, cardio y otro deporte')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Agregar' })).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Hecho: gym, cardio y otro deporte')).toBeVisible()
})

test('una marca de cuando solo contaba el gym se ve como gym', async ({ page }) => {
  const datos = conDias('2027-01-04')
  delete datos.marcas['2027-01-04'].actividades
  await abrirApp(page, { datos })
  await expect(page.getByText('Hecho: gym')).toBeVisible()
})

test('con las opciones abiertas desde ayer, marca el día en que se toca', async ({ page }) => {
  await abrirApp(page, { ahora: enMexico('2027-01-05', '23:59:58') })
  await page.getByRole('button', { name: hoyFui }).click()
  await page.clock.fastForward('00:03')
  await page.getByRole('button', { name: 'Cardio' }).click()
  await expect(page.getByRole('listitem', { name: 'miércoles 6 de enero, marcado' })).toBeVisible()
  await expect(page.getByRole('listitem', { name: 'martes 5 de enero, sin marcar' })).toBeVisible()
})

test('elegir la actividad no le quita espacio al guerrero y se alcanza en un iPhone chico', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await abrirApp(page)
  const alto = async () => (await page.locator('.escena').boundingBox())!.height
  const antes = await alto()
  await page.getByRole('button', { name: hoyFui }).click()
  for (const name of ['Gym', 'Cardio', 'Otro deporte', 'Cancelar']) {
    const caja = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    expect(caja.height).toBeGreaterThanOrEqual(44)
    expect(caja.x + caja.width).toBeLessThanOrEqual(375)
  }
  expect(await alto()).toBe(antes)
  await page.getByRole('button', { name: 'Gym', exact: true }).click()
  await hacerEjercicio(page, 'Cardio', 'Agregar')
  await hacerEjercicio(page, 'Otro deporte', 'Agregar')
  expect(await alto()).toBe(antes)
})

test('con hábitos resume los de hoy y abre su pantalla', async ({ page }) => {
  const ahora = enMexico('2027-01-07')
  let datos = anotados(conHabitos(conDias('2027-01-04')), 'leer', 1, '2027-01-07')
  await abrirApp(page, { ahora, datos })
  await page.getByRole('button', { name: 'Hábitos de hoy: 1 de 3' }).click()
  await expect(page.getByRole('heading', { name: 'Hábitos' })).toBeVisible()
  // Ya cumplieron su semana desde ayer: hoy no toca ninguno.
  datos = crearHabito(conDias(), 'leer', { nombre: 'Leer', clase: 'hecho', dias: 2 }, enMexico('2026-12-23'))
  await sembrar(page, anotados(datos, 'leer', 1, '2027-01-04', '2027-01-05'))
  await expect(page.getByRole('button', { name: 'Hábitos de hoy: listos' })).toBeVisible()
})

test('sin hábitos vigentes no aparece el resumen', async ({ page }) => {
  const datos = crearHabito(conDias(), 'leer', { nombre: 'Leer', clase: 'hecho', dias: 2 }, enMexico('2027-01-04'))
  await abrirApp(page, { datos })
  await expect(page.getByRole('button', { name: hoyFui })).toBeVisible()
  await expect(page.getByRole('button', { name: /Hábitos de hoy/ })).toHaveCount(0)
})

for (const [width, height] of [[375, 667], [402, 874]]) {
  test(`los hábitos no le quitan espacio al guerrero en ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const ahora = enMexico('2027-01-07')
    await abrirApp(page, { ahora, datos: conDias('2027-01-04') })
    const escena = async () => (await page.locator('.escena').boundingBox())!.height
    const antes = await escena()
    await sembrar(page, conHabitos(conDias('2027-01-04')))
    for (const name of ['Marcar ayer, miércoles', 'Hábitos de hoy: 0 de 3']) {
      const caja = (await page.getByRole('button', { name }).boundingBox())!
      expect(caja.height).toBe(48) // en un solo renglón
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(width)
    }
    await expect.poll(escena).toBe(antes)
  })
}

test('el lunes, si falta un hábito de la semana pasada, el aviso abre Hábitos', async ({ page }) => {
  const dias = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']
  let datos = crearHabito(conDias(...dias), 'leer', { nombre: 'Leer', clase: 'hecho', dias: 4 }, enMexico('2026-12-30'))
  datos = anotados(datos, 'leer', 1, ...dias.slice(0, 3))
  await abrirApp(page, { ahora: enMexico('2027-01-11'), datos })
  await page.getByRole('button', { name: 'Marca el domingo hoy, si lo hiciste. Falta: Leer.' }).click()
  await page.getByRole('button', { name: 'Marcar ayer, domingo' }).click()
  await page.getByRole('button', { name: 'Hecho, Leer' }).click()
  await page.getByRole('button', { name: 'Inicio' }).click()
  await expect(page.getByText('Falta: Leer')).toHaveCount(0)
  await expect(page.getByText('1 semana de racha')).toBeVisible()
})
