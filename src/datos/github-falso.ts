// Solo para pruebas: un repo privado en memoria que responde como la API de GitHub.
import { createHash } from 'node:crypto'

const BASE = 'https://api.github.com/repos/rodrigojacobs123/guerrero-gym-datos/'
export const TOKEN_FALSO = 'github_pat_de_prueba_1234'

export function crearGitHubFalso(token = TOKEN_FALSO) {
  const archivos = new Map<string, Uint8Array<ArrayBuffer>>()
  const pedidos: { metodo: string; ruta: string; cuerpo: string; cache?: RequestCache }[] = []
  const sha = (bytes: Uint8Array) => createHash('sha1').update(bytes).digest('hex')
  const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status })

  const falso = {
    archivos,
    pedidos,
    /** Se llama antes de cada escritura: sirve para que "otro equipo" se adelante. */
    antesDeEscribir: null as null | ((ruta: string) => void),
    poner: (ruta: string, contenido: unknown) =>
      void archivos.set(ruta, new TextEncoder().encode(typeof contenido === 'string' ? contenido : JSON.stringify(contenido))),
    ver: (ruta: string) => JSON.parse(new TextDecoder().decode(archivos.get(ruta))),
    pedir: (async (url: string | URL | Request, opciones: RequestInit = {}) => {
      const metodo = opciones.method ?? 'GET'
      const [ruta] = decodeURIComponent(String(url).replace(BASE, '')).split('?')
      const cabeceras = new Headers(opciones.headers)
      pedidos.push({ metodo, ruta, cuerpo: String(opciones.body ?? ''), cache: opciones.cache })
      if (cabeceras.get('Authorization') !== `Bearer ${token}`) return json(401, { message: 'Bad credentials' })
      if (ruta === 'git/trees/HEAD') {
        if (!archivos.size) return json(409, { message: 'Git Repository is empty.' })
        return json(200, { tree: [...archivos].map(([path, b]) => ({ path, type: 'blob', sha: sha(b) })), truncated: false })
      }
      const archivo = ruta.replace('contents/', '')
      const actual = archivos.get(archivo)
      if (metodo === 'GET') {
        if (!actual) return json(404, { message: 'Not Found' })
        if (cabeceras.get('Accept')?.includes('raw')) return new Response(actual)
        return json(200, { sha: sha(actual), encoding: 'base64', content: Buffer.from(actual).toString('base64').replace(/.{60}/g, '$&\n') })
      }
      falso.antesDeEscribir?.(archivo)
      const cuerpo = JSON.parse(String(opciones.body))
      const vigente = archivos.get(archivo)
      if (vigente && !cuerpo.sha) return json(422, { message: '"sha" wasn\'t supplied.' })
      if (cuerpo.sha && (!vigente || cuerpo.sha !== sha(vigente))) return json(409, { message: 'does not match' })
      const bytes = new Uint8Array(Buffer.from(cuerpo.content, 'base64'))
      archivos.set(archivo, bytes)
      return json(vigente ? 200 : 201, { content: { sha: sha(bytes) } })
    }) as typeof fetch,
  }
  return falso
}
