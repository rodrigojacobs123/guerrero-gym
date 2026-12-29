import { expect, test, type Page } from '@playwright/test'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { quitarHabito } from '../src/datos/habitos.ts'
import { abrirApp, conDias, enMexico, sinEspacio } from './app'
import { anotados, conHabitos } from './datos'
import { conGitHubFalso } from './github'

const boton = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const tarjeta = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const abrir = async (page: Page, opciones: Parameters<typeof abrirApp>[1] = {}) => {
  const errores = await abrirApp(page, { ahora: enMexico('2027-01-06'), datos: conHabitos(), ...opciones })
  await boton(page, 'Hábitos').click()
  return errores
}

test('sin hábitos explica la regla y agrega uno de cada clase, que empiezan el lunes', async ({ page }) => {
  const errores = await abrir(page, { datos: conDias('2027-01-04') })
  await expect(page.getByText('Agrega lo que quieres mantener. Para cumplir la semana tienes que lograrlos todos.')).toBeVisible()
  await expect(tarjeta(page, 'Ejercicio')).toContainText('1/5')

  const agregar = async (nombre: string, clase: string, dias: string) => {
    await boton(page, 'Agregar hábito').click()
    await expect(page.getByText('Empieza el lunes 11 de enero. Si falla uno, la semana no se cumple.')).toBeVisible()
    await page.getByLabel('Nombre').fill(nombre)
    await page.getByRole('radio', { name: clase }).check()
    await page.getByRole('radio', { name: dias, exact: true }).check()
  }
  await agregar('Leer', 'Hecho o no hecho', '4')
  await boton(page, 'Agregar').click()
  await agregar('Agua', 'Con cantidad', '7')
  await boton(page, 'Agregar').click()
  await expect(page.getByRole('alert')).toContainText('Escribe una cantidad mayor que 0')
  await page.getByLabel('Cantidad al día').fill('1,5')
  await page.getByLabel('Unidad').fill('L')
  await boton(page, 'Agregar').click()
  await agregar('Sin refresco', 'Algo que evitar', '5')
  await boton(page, 'Agregar').click()

  await expect(page.getByRole('heading', { name: 'Empiezan el lunes 11 de enero' })).toBeVisible()
  await expect(page.getByText('7 días por semana, 1.5 L al día')).toBeVisible()
  await expect(tarjeta(page, 'Leer')).toHaveCount(0)
  await page.clock.setFixedTime(enMexico('2027-01-11'))
  await page.reload()
  await boton(page, 'Hábitos').click()
  await boton(page, 'Hecho, Leer').click()
  await expect(tarjeta(page, 'Leer')).toContainText('1/4')
  expect(errores).toEqual([])
})

test('un toque marca y otro deshace, y todo sobrevive a recargar', async ({ page }) => {
  await abrir(page)
  for (const [name, cuenta] of [['Hecho, Leer', '1/4'], ['Lo logré, Sin refresco', '1/5']]) {
    const de = tarjeta(page, name.split(', ')[1])
    await boton(page, name).click()
    await expect(de).toContainText(cuenta)
    await boton(page, name).click()
    await expect(de).toContainText(cuenta.replace('1/', '0/'))
    await boton(page, name).click()
    await expect(boton(page, name)).toHaveAttribute('aria-pressed', 'true')
  }
  await page.reload()
  await boton(page, 'Hábitos').click()
  await expect(tarjeta(page, 'Leer')).toContainText('1/4')
})

test('una cantidad se suma, se corrige y llena el día al llegar', async ({ page }) => {
  await abrir(page)
  const agua = tarjeta(page, 'Agua')
  const poner = async (texto: string, accion: string) => {
    await boton(page, 'Anotar, Agua').click()
    await agua.getByLabel('Cuánto (L)').fill(texto)
    await agua.getByRole('button', { name: accion }).click()
  }
  await expect(agua).toContainText('0 de 2 L')
  await poner('1,5', 'Sumar')
  await expect(agua).toContainText('1.5 de 2 L')
  await expect(agua).toContainText('0/7')
  await poner('0.5', 'Sumar')
  await expect(agua).toContainText('2 de 2 L')
  await expect(agua).toContainText('1/7')
  await poner('mucha', 'Sumar')
  await expect(page.getByRole('alert')).toContainText('Escribe un número, como 2 o 1,5.')
  await agua.getByRole('button', { name: 'Cancelar' }).click()
  await poner('0', 'Cambiar total')
  await expect(agua).toContainText('0 de 2 L')
  await expect(agua).toContainText('0/7')
})

test('el lunes, ayer usa los hábitos de la semana pasada y no baja lo que ya estaba', async ({ page }) => {
  let datos = anotados(conHabitos(), 'agua', 1.5, '2027-01-10')
  datos = anotados(datos, 'refresco', 1, '2027-01-10')
  datos = quitarHabito(datos, 'leer', enMexico('2027-01-07'))
  await abrir(page, { ahora: enMexico('2027-01-11'), datos })
  await expect(tarjeta(page, 'Leer')).toHaveCount(0)
  await boton(page, 'Marcar ayer, domingo').click()
  await expect(page.getByRole('heading', { name: 'Ayer, domingo 10 de enero' })).toBeVisible()
  await boton(page, 'Hecho, Leer').click()
  await expect(tarjeta(page, 'Leer')).toContainText('1/4')
  await expect(boton(page, 'Lo logré, Sin refresco')).toBeDisabled()
  const agua = tarjeta(page, 'Agua')
  await boton(page, 'Anotar, Agua').click()
  await agua.getByLabel('Cuánto (L)').fill('1')
  await agua.getByRole('button', { name: 'Cambiar total' }).click()
  await expect(page.getByRole('alert')).toContainText('Ayer ya tenías 1.5 L: solo puedes sumarle.')
  await agua.getByLabel('Cuánto (L)').fill('0,5')
  await agua.getByRole('button', { name: 'Sumar' }).click()
  await expect(agua).toContainText('1/7')
  await boton(page, 'Volver a hoy').click()
  await expect(agua).toContainText('0/7')
})

test('cambiar la meta y quitar valen desde el lunes, y se puede dar marcha atrás', async ({ page }) => {
  await abrir(page, { datos: anotados(conHabitos(), 'leer', 1, '2027-01-04', '2027-01-05') })
  await boton(page, 'Editar Leer').click()
  await page.getByRole('radio', { name: '2', exact: true }).check()
  await expect(page.getByText('La meta nueva vale desde el lunes 11 de enero.')).toBeVisible()
  await page.getByLabel('Nombre').fill('Leer un libro')
  await boton(page, 'Guardar').click()
  const libro = tarjeta(page, 'Leer un libro')
  await expect(libro).toContainText('2/4')
  await expect(libro).toContainText('Desde el lunes 11 de enero: 2 días por semana')

  await boton(page, 'Editar Leer un libro').click()
  await boton(page, 'Quitar hábito').click()
  await expect(page.getByText('Sigue contando hasta el domingo. Lo que ya anotaste se conserva.')).toBeVisible()
  await boton(page, 'Quitar').click()
  await expect(libro).toContainText('Termina el domingo 10 de enero')
  await boton(page, 'Editar Leer un libro').click()
  await boton(page, 'Conservar').click()
  await expect(libro).not.toContainText('Termina')
  await expect(libro).toContainText('2/4')
})

test('uno quitado queda aparte y se puede volver a empezar', async ({ page }) => {
  const datos = quitarHabito(conHabitos(), 'leer', enMexico('2026-12-30'))
  await abrir(page, { datos })
  await expect(tarjeta(page, 'Leer')).toHaveCount(0)
  await boton(page, 'Volver a empezar Leer').click()
  await boton(page, 'Volver a empezar').click()
  await expect(page.getByRole('heading', { name: 'Empieza el lunes 11 de enero' })).toBeVisible()
})

test('con la pantalla abierta desde ayer, anota el día en que se toca', async ({ page }) => {
  await abrir(page, { ahora: enMexico('2027-01-05', '23:59:58') })
  await page.clock.fastForward('00:03')
  await boton(page, 'Hecho, Leer').click()
  await page.clock.runFor(6000)
  await expect(tarjeta(page, 'Leer').getByRole('listitem', { name: 'miércoles 6 de enero, marcado' })).toBeVisible()
  await expect(tarjeta(page, 'Leer').getByRole('listitem', { name: 'martes 5 de enero, sin marcar' })).toBeVisible()
})

test('se suben a sus archivos y otro teléfono los recibe', async ({ page, browser, baseURL }) => {
  const github = await conGitHubFalso(page)
  const conectar = async (p: Page) => {
    await p.getByRole('button', { name: 'Inicio', exact: true }).click()
    await p.getByRole('button', { name: 'Ajustes' }).click()
    await p.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
    await p.getByRole('button', { name: 'Guardar token' }).click()
    await expect(p.getByText('Todo está guardado en tu repositorio.')).toBeVisible()
  }
  await abrir(page)
  await boton(page, 'Hecho, Leer').click()
  await conectar(page)
  expect(Object.keys(github.ver('datos/habitos.json').habitos)).toEqual(['leer', 'agua', 'refresco'])
  expect(Object.keys(github.ver('datos/habitos/2027-01.json').registros)).toEqual(['leer/2027-01-06'])

  const contexto = await browser.newContext({ baseURL })
  const otro = await contexto.newPage()
  const copia = await conGitHubFalso(otro)
  for (const [ruta, contenido] of github.archivos) copia.archivos.set(ruta, contenido)
  await abrirApp(otro, { ahora: enMexico('2027-01-06'), arte: false })
  await conectar(otro)
  await boton(otro, 'Hábitos').click()
  await expect(tarjeta(otro, 'Leer')).toContainText('1/4')
  await contexto.close()
})

test('si no se puede guardar, lo dice y no finge', async ({ page }) => {
  await abrir(page)
  await sinEspacio(page)
  await boton(page, 'Hecho, Leer').click()
  await expect(page.getByRole('alert')).toContainText('No pude guardar ese cambio')
  await expect(tarjeta(page, 'Leer')).toContainText('0/4')
  await boton(page, 'Agregar hábito').click()
  await page.getByLabel('Nombre').fill('Meditar')
  await boton(page, 'Agregar').click()
  await expect(page.getByLabel('Nombre')).toHaveValue('Meditar')
})

test('todo cabe en un iPhone chico, también con un nombre largo', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await abrir(page)
  const revisar = async () => {
    for (const control of await page.getByRole('button').or(page.getByRole('textbox')).all()) {
      const caja = (await control.boundingBox())!
      expect(caja.height).toBeGreaterThanOrEqual(44)
      expect(caja.x).toBeGreaterThanOrEqual(0)
      expect(caja.x + caja.width).toBeLessThanOrEqual(375)
    }
    expect(await page.locator('.pantalla').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
  }
  await boton(page, 'Editar Leer').click()
  await page.getByLabel('Nombre').fill('Estudiarinterrumpidamentetodoslosdiasya')
  await revisar()
  await boton(page, 'Guardar').click()
  await boton(page, 'Anotar, Agua').click()
  await revisar()
})
