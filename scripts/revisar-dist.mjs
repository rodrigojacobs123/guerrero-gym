// Última revisión antes de publicar: qué hay en la carpeta compilada que no debería salir de la Mac.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { tieneLlave } from './revisar-privacidad.mjs'

/** Se lista lo permitido y no lo prohibido: un tipo de archivo nuevo detiene la publicación hasta revisarlo. */
const PERMITIDOS = [/^index\.html$/, /^\.nojekyll$/, /^manifest\.webmanifest$/, /^(sw|workbox-[\w-]+)\.js$/, /^assets\/[^/]+\.(js|css)$/, /^icono-(180|192|512)\.png$/]

export function revisarDist(carpeta, ejercicios) {
  if (!existsSync(join(carpeta, 'index.html'))) return ['No hay app compilada en dist/.']
  const archivos = readdirSync(carpeta, { recursive: true, withFileTypes: true })
    .filter((a) => !a.isDirectory())
    .map((a) => relative(carpeta, join(a.parentPath, a.name)))
    .sort()
  return archivos.flatMap((archivo) => {
    const problemas = []
    if (!PERMITIDOS.some((p) => p.test(archivo))) problemas.push('este tipo de archivo no se publica')
    if (!archivo.endsWith('.png')) {
      const texto = readFileSync(join(carpeta, archivo), 'utf8')
      if (tieneLlave(archivo, texto)) problemas.push('contiene una llave')
      if (/\/Users\/\w/.test(texto)) problemas.push('contiene una ruta de la Mac')
      if (/arte-privado|privado\//.test(texto)) problemas.push('menciona la carpeta privada')
      for (const e of ejercicios) if (texto.toLowerCase().includes(e.toLowerCase())) problemas.push(`contiene un ejercicio de tu tabla (${e})`)
    }
    return problemas.map((p) => `${archivo}: ${p}`)
  })
}
