// Publica la app: corre todas las pruebas, compila, revisa que no salga nada privado, enseña la lista y pide confirmar.
// Uso: npm run publicar
import { execFile, execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'
import { archivosProhibidos, tieneLlave } from './revisar-privacidad.mjs'
import { revisarDist } from './revisar-dist.mjs'

const correr = promisify(execFile)
const git = (...argumentos) => execFileSync('git', argumentos, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim()
const detener = (mensaje) => {
  console.error(`\nNo se publicó nada. ${mensaje}`)
  process.exit(1)
}
const probar = async (nombre, programa, argumentos, entorno = {}) => {
  try {
    await correr(programa, argumentos, { env: { ...process.env, ...entorno }, maxBuffer: 64 * 1024 * 1024 })
    console.log(`  bien: ${nombre}`)
  } catch (e) {
    console.error(`${e.stdout ?? ''}${e.stderr ?? ''}`.slice(-3000))
    detener(`Fallaron las ${nombre}.`)
  }
}

if (git('branch', '--show-current') !== 'main') detener('Cambia primero a la rama main.')
if (git('status', '--porcelain')) detener('Hay cambios sin guardar en git.')
if (process.env.PANTALLA_BLOQUEADA) detener('Desbloquea la Mac: las pruebas de Safari necesitan toques reales.')

console.log('Pruebas:')
await Promise.all([
  probar('pruebas de lógica', 'npx', ['vitest', 'run']),
  probar('pruebas de Python', '.venv/bin/pytest', ['-q']),
  probar('revisiones de tipos y compilación', 'npm', ['run', 'build']),
])
// Con `npm run dev` abierto se usa ese servidor: Vite no deja arrancar otro del mismo proyecto.
const abierto = await fetch('http://localhost:5173').then((r) => r.ok, () => false)
await probar('pruebas de pantalla', 'npx', ['playwright', 'test'], abierto ? { URL_PRUEBAS: 'http://localhost:5173' } : {})
await probar('pruebas de la app compilada', 'npx', ['playwright', 'test', '-c', 'playwright.publicada.config.ts'])

const ejercicios = Object.keys(JSON.parse(readFileSync('privado/zonas-ejercicios.json', 'utf8')))
const problemas = revisarDist('dist', ejercicios)
if (problemas.length) detener(`La app compilada tiene algo que no debe salir:\n  ${problemas.join('\n  ')}`)

// Lo que se sube es toda la historia, no solo los archivos de hoy.
const historia = [...new Set(git('log', 'main', '--name-only', '--format=', '-z').split('\0').map((r) => r.trim()).filter(Boolean))]
const prohibidos = archivosProhibidos(historia)
if (prohibidos.length) detener(`El historial tiene archivos privados:\n  ${prohibidos.join('\n  ')}`)
const cambios = git('log', 'main', '-p', '--format=%B').toLowerCase()
if (tieneLlave('historial', cambios)) detener('El historial contiene una llave.')
const reales = ejercicios.filter((e) => cambios.includes(e.toLowerCase()))
if (reales.length) detener(`El historial menciona ejercicios de tu tabla: ${reales.join(', ')}`)

const publicada = git('ls-remote', 'origin', 'refs/heads/gh-pages', 'refs/heads/main')
const remota = (rama) => publicada.split('\n').find((l) => l.endsWith(`/${rama}`))?.split('\t')[0]
const nuevos = remota('main') ? git('log', '--oneline', `${remota('main')}..main`) : git('log', '--oneline', 'main')
console.log(`\nSe hará público en ${git('remote', 'get-url', 'origin')}:`)
console.log(`\nCódigo (rama main): ${git('ls-files').split('\n').length} archivos. Cambios nuevos:\n${nuevos.replace(/^/gm, '  ') || '  ninguno'}`)
console.log(`\nApp (rama gh-pages):\n${readdirSync('dist', { recursive: true }).sort().map((a) => `  ${a}`).join('\n')}`)

const lector = createInterface({ input: process.stdin, output: process.stdout })
const respuesta = await lector.question('\nEscribe publicar para continuar: ')
lector.close()
if (respuesta.trim().toLowerCase() !== 'publicar') detener('No confirmaste.')

// Se arma el commit de la app con un índice aparte: no toca tus archivos ni cambia de rama.
const indice = `${git('rev-parse', '--absolute-git-dir')}/indice-publicar`
const conIndice = (...argumentos) => execFileSync('git', argumentos, { encoding: 'utf8', env: { ...process.env, GIT_INDEX_FILE: indice } }).trim()
rmSync(indice, { force: true })
conIndice('--work-tree=dist', 'add', '--all', '--force', '.')
const arbol = conIndice('write-tree')
rmSync(indice, { force: true })
const anterior = remota('gh-pages')
if (anterior) git('fetch', '--quiet', 'origin', 'gh-pages')
const commit = git('commit-tree', arbol, ...(anterior ? ['-p', anterior] : []), '-m', `Publicar ${git('rev-parse', '--short', 'main')}`)
git('push', '--quiet', 'origin', 'main', `${commit}:refs/heads/gh-pages`)
console.log('\nListo. GitHub tarda uno o dos minutos en mostrar la versión nueva.')
