import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { revisarHistorial } from './revisar-historial.mjs'

const CORREO = '1+alguien@users.noreply.github.com'
function repo() {
  const carpeta = mkdtempSync(join(tmpdir(), 'historial-'))
  const git = (...a) => execFileSync('git', ['-C', carpeta, '-c', 'user.name=x', '-c', `user.email=${CORREO}`, '-c', 'core.hooksPath=/dev/null', ...a], { encoding: 'utf8', stdio: 'pipe' })
  const guardar = (ruta, texto, ...extra) => {
    writeFileSync(join(carpeta, ruta), texto)
    git('add', '-A')
    git(...extra, 'commit', '-qm', `cambio en ${ruta}`)
  }
  git('init', '-q', '-b', 'main')
  guardar('a.ts', 'let a')
  return { carpeta, git, guardar }
}

test('un historial limpio pasa', () => {
  expect(revisarHistorial(repo().carpeta, 'main', ['Press Secreto'])).toEqual([])
})

test('encuentra lo que se agregó y luego se borró', () => {
  const { carpeta, git, guardar } = repo()
  guardar('b.ts', `"press secreto" en ${homedir()}/x`)
  git('rm', '-q', 'b.ts')
  git('commit', '-qm', 'quitar')
  expect(revisarHistorial(carpeta, 'main', ['Press Secreto'])).toEqual(['menciona un ejercicio de tu tabla (Press Secreto)', 'contiene una ruta de la Mac'])
})

test('encuentra un archivo privado que entró en una unión de ramas', () => {
  const { carpeta, git, guardar } = repo()
  git('switch', '-qc', 'otra')
  guardar('c.ts', 'let c')
  git('switch', '-q', 'main')
  guardar('d.ts', 'let d')
  git('merge', '-q', '--no-commit', '--no-ff', 'otra')
  guardar('datos.csv', '1')
  expect(revisarHistorial(carpeta, 'main', [])).toEqual(['tiene el archivo privado datos.csv'])
})

test('no deja publicar un correo personal', () => {
  const { carpeta, guardar } = repo()
  guardar('e.ts', 'let e', '-c', 'user.email=yo@correo.test')
  expect(revisarHistorial(carpeta, 'main', [])).toEqual(['tiene commits con un correo que no es el privado de GitHub'])
})
