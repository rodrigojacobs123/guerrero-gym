// Arma en privado/repo-datos/ el arte aprobado que llevará el repositorio privado. No sube nada.
// Uso: node scripts/preparar-repo-datos.ts forma1 [forma2 …] [--con-zonas]
// --con-zonas agrega tu tabla de ejercicios. Es solo para un repositorio nuevo: pisaría tus correcciones.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { repartir } from '../src/datos/archivos.ts'
import { ARCHIVOS, carpetaDe, type Vista } from '../src/datos/arte.ts'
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
  const argumentos = process.argv.slice(2)
  const formas = argumentos.filter((a) => /^forma[1-6]$/.test(a))
  if (!formas.length) throw new Error('Di qué formas ya están aprobadas, por ejemplo: forma1')
  if (argumentos.includes('--con-zonas')) {
    const tabla: TablaZonas = JSON.parse(readFileSync(join(privado, 'zonas-ejercicios.json'), 'utf8'))
    for (const [ruta, contenido] of Object.entries(archivoDeZonas(tabla, new Date()))) writeFileSync(preparar(ruta), JSON.stringify(contenido))
  }
  for (const forma of formas) {
    for (const vista of ['frente', 'espalda'] as Vista[]) {
      const carpeta = carpetaDe(forma, vista)
      const origen = join(privado, 'arte', carpeta, 'final')
      if (!existsSync(origen)) continue
      for (const archivo of ARCHIVOS[vista]) copyFileSync(join(origen, archivo), preparar(`arte/${carpeta}/${archivo}`))
      console.log(`${carpeta}: ${ARCHIVOS[vista].length} archivos en ${destino}`)
    }
  }
}
