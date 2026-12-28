import { createReadStream, existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

const RUTA = /^\/arte-privado\/(prueba|forma[1-6])(\/espalda)?\/((?:delgado|musculoso|pelo|ojos|silueta)\.webp|zonas\.json)$/

/** Entrega solo las capas finales. Cualquier otra ruta de privado/ responde 404. */
export function servirArte(privado: string) {
  return (pedido: IncomingMessage, respuesta: ServerResponse, siguiente: () => void) => {
    const ruta = (pedido.url ?? '').split('?')[0]
    if (!ruta.startsWith('/arte-privado')) return siguiente()
    const partes = RUTA.exec(ruta)
    const archivo = partes && join(privado, 'arte', partes[1], partes[2] ?? '', 'final', partes[3])
    if (!archivo || !existsSync(archivo)) {
      respuesta.writeHead(404).end()
      return
    }
    respuesta.writeHead(200, {
      'Content-Type': archivo.endsWith('.json') ? 'application/json' : 'image/webp',
      'Cache-Control': 'no-store',
    })
    createReadStream(archivo).pipe(respuesta)
  }
}

/** Existe solo con `npm run dev`: la versión publicada no contiene estas imágenes. */
export function artePrivado(): Plugin {
  return {
    name: 'arte-privado',
    apply: 'serve',
    configureServer(servidor) {
      servidor.middlewares.use(servirArte(resolve(servidor.config.root, 'privado')))
    },
  }
}
