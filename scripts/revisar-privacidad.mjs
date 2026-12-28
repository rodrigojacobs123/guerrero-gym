// Evita que archivos personales entren a git. Lo ejecuta .githooks/pre-commit.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REGLAS = [
  /(^|\/)\.env(\.(?!example$)[^/]*)?$/i,
  /^(privado|docs|capturas)\//i,
  /\.(xlsx|xls|csv|heic|png|jpe?g|webp)$/i,
]

export function archivosProhibidos(rutas) {
  return rutas.filter((ruta) => REGLAS.some((regla) => regla.test(ruta)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const preparados = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'],
    { encoding: 'utf8' },
  ).split('\0').filter(Boolean)
  const prohibidos = archivosProhibidos(preparados)
  if (prohibidos.length > 0) {
    console.error('Commit detenido. Estos archivos son privados:\n' + prohibidos.map((r) => `  - ${r}`).join('\n'))
    process.exit(1)
  }
}
