// Capturas de Récords y Ajustes con datos inventados. Quedan en capturas/, fuera de git.
import { webkit } from '@playwright/test'
import { TOKEN_FALSO } from '../src/datos/github-falso.ts'
import { abrirApp, enMexico } from './app.ts'
import { mesInventado } from './datos.ts'
import { conGitHubFalso } from './github.ts'

const navegador = await webkit.launch()
const page = await (await navegador.newContext({ baseURL: process.env.URL_PRUEBAS ?? 'http://localhost:5173', viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true })).newPage()
const foto = (nombre: string) => page.screenshot({ path: `capturas/fase2-${nombre}.png` })
await conGitHubFalso(page)
await abrirApp(page, { ahora: enMexico('2027-01-18'), datos: mesInventado() })
await page.getByRole('button', { name: 'Récords' }).click()
await page.getByRole('button', { name: /^Pecho/ }).click()
await foto('records-zonas')
await page.getByRole('button', { name: /^Pecho/ }).click()
await page.getByLabel('Ejercicio').selectOption('Press de prueba')
await page.getByLabel('Ejercicio').evaluate((e) => e.scrollIntoView({ block: 'start' }))
await foto('records-ejercicio')
await page.getByRole('button', { name: 'Inicio' }).click()
await page.getByRole('button', { name: 'Ajustes' }).click()
await foto('ajustes-sin-token')
await page.getByLabel('Token de GitHub').fill(TOKEN_FALSO)
await page.getByRole('button', { name: 'Guardar token' }).click()
await page.getByText('Todo está guardado').waitFor()
await page.getByText(/Zonas de tus/).click()
await foto('ajustes-conectado')
await navegador.close()
