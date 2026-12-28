// Arma en privado/repo-datos/ lo que llevará el repositorio privado al estrenarlo: tu tabla de zonas y el arte de la forma 1.
// Uso: node scripts/preparar-repo-datos.ts. No sube nada.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { repartir } from '../src/datos/archivos.ts'
import { ARCHIVOS } from '../src/datos/arte.ts'
import { VACIO } from '../src/datos/tipos.ts'
import type { TablaZonas } from '../src/reglas/tipos.ts'

/** Cada zona lleva la fecha en que se asignó: sin ella, la app no sabría que una corrección tuya es más reciente. */
export function archivoDeZonas(tabla: TablaZonas, ahora: Date): Record<string, unknown> {
  const cambiada = ahora.toISOString()
  return repartir({ ...VACIO, zonas: Object.fromEntries(Object.entries(tabla).map(([ejercicio, zona]) => [ejercicio, { ...zona, cambiada }])) })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const privado = join(dirname(fileURLToPath(import.meta.url)), '..', 'privado')
  const destino = join(privado, 'repo-datos')
  const preparar = (ruta: string) => {
    mkdirSync(dirname(join(destino, ruta)), { recursive: true })
    return join(destino, ruta)
  }
  const tabla: TablaZonas = JSON.parse(readFileSync(join(privado, 'zonas-ejercicios.json'), 'utf8'))
  for (const [ruta, contenido] of Object.entries(archivoDeZonas(tabla, new Date()))) writeFileSync(preparar(ruta), JSON.stringify(contenido))
  for (const archivo of ARCHIVOS) copyFileSync(join(privado, 'arte', 'forma1', 'final', archivo), preparar(`arte/forma1/${archivo}`))
  console.log(`Listo en ${destino}: ${Object.keys(tabla).length} ejercicios y ${ARCHIVOS.length} archivos de arte.`)
}
