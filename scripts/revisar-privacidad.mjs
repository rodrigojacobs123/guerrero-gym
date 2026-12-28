// Evita que archivos personales y llaves entren a git. Lo ejecuta .githooks/pre-commit.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REGLAS = [
  /(^|\/)\.env(\.(?!example$)[^/]*)?$/i,
  /^(privado|docs|capturas)\//i,
  /^arte\/lotes\/(?!ejemplo\.toml$)/i,
  /\.(xlsx|xlsm|xls|csv|numbers)$/i,
  /\.(heic|heif|png|jpe?g|webp|gif|avif|tiff?|dng|mov|mp4|m4v)$/i,
]
/** Un rayo dibujado con código, sin la cara de nadie. Son las únicas imágenes que se publican. */
const ICONO_PUBLICO = /^public\/icono-(180|192|512)\.png$/
const LLAVES = [/\bsk-[\w-]{20,}/, /\bgithub_pat_\w{20,}/, /\bgh[pousr]_\w{20,}/]

export function archivosProhibidos(rutas) {
  return rutas.filter((ruta) => !ICONO_PUBLICO.test(ruta) && REGLAS.some((regla) => regla.test(ruta)))
}

export function tieneLlave(ruta, contenido) {
  // El ejemplo solo lleva nombres: cualquier valor es una llave escrita en el archivo equivocado.
  if (/(^|\/)\.env\.example$/i.test(ruta) && /^[ \t]*\w+[ \t]*=[ \t]*\S/m.test(contenido)) return true
  return LLAVES.some((llave) => llave.test(contenido))
}

const git = (...argumentos) => execFileSync('git', argumentos, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preparados = git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean)
  const prohibidos = archivosProhibidos(preparados)
  const conLlave = preparados.filter((ruta) => !prohibidos.includes(ruta) && tieneLlave(ruta, git('show', `:${ruta}`)))
  const lista = (rutas) => rutas.map((ruta) => `  - ${ruta}`).join('\n')
  if (prohibidos.length > 0) console.error(`Commit detenido. Estos archivos son privados:\n${lista(prohibidos)}`)
  if (conLlave.length > 0) console.error(`Commit detenido. Estos archivos contienen una llave:\n${lista(conLlave)}`)
  if (prohibidos.length + conLlave.length > 0) process.exit(1)
}
