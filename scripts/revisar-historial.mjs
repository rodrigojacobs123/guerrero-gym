// Lo que se publica es toda la historia de git, no solo los archivos de hoy: algo borrado sigue ahí.
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { archivosProhibidos, tieneLlave } from './revisar-privacidad.mjs'

export function revisarHistorial(carpeta, rama, ejercicios) {
  const git = (...argumentos) => execFileSync('git', ['-C', carpeta, ...argumentos], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
  // Sin separate, git calla lo que se agregó dentro de una unión de ramas.
  const historia = (...argumentos) => git('log', rama, '--diff-merges=separate', ...argumentos)

  const rutas = [...new Set(historia('--name-only', '--format=', '-z').split('\0').map((r) => r.trim()).filter(Boolean))]
  const cambios = historia('-p', '--format=%B')
  const enMinusculas = cambios.toLowerCase()
  const correos = git('log', rama, '--format=%ae%n%ce').split('\n').filter(Boolean)

  return [
    ...archivosProhibidos(rutas).map((ruta) => `tiene el archivo privado ${ruta}`),
    ...(tieneLlave('historial', cambios) ? ['contiene una llave'] : []),
    ...ejercicios.filter((e) => enMinusculas.includes(e.toLowerCase())).map((e) => `menciona un ejercicio de tu tabla (${e})`),
    ...(cambios.includes(homedir()) ? ['contiene una ruta de la Mac'] : []),
    ...(correos.every((c) => c.endsWith('@users.noreply.github.com')) ? [] : ['tiene commits con un correo que no es el privado de GitHub']),
  ]
}
