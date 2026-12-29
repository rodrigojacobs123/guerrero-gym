export const REPO_DE_DATOS = 'guerrero-gym-datos'
const BASE = `https://api.github.com/repos/rodrigojacobs123/${REPO_DE_DATOS}`
const ESPERA_MAXIMA = 20_000
/** Una imagen pesa mucho más que un dato: con mala señal necesita más tiempo. */
const ESPERA_DESCARGA = 90_000

export type Problema = 'sin señal' | 'token' | 'permiso' | 'github'

const MENSAJES: Record<Problema, string> = {
  'sin señal': 'Sin señal. Tus cambios están guardados en el teléfono y se subirán después.',
  token: 'Tu token venció o está mal copiado. Crea otro y pégalo en Ajustes.',
  permiso: `El token no puede abrir ${REPO_DE_DATOS}. Revisa que tenga acceso a ese repositorio, con permiso de contenido para leer y escribir.`,
  github: 'GitHub no respondió bien. Tus cambios están guardados en el teléfono y lo intentaré después.',
}

export class ErrorDeGitHub extends Error {
  readonly problema: Problema
  constructor(problema: Problema, mensaje = MENSAJES[problema]) {
    super(mensaje)
    this.problema = problema
  }
}

/** Otro equipo cambió el archivo después de que lo leímos. */
export class Conflicto extends Error {}

export interface Repo {
  /** Archivos dentro de una carpeta, a cualquier profundidad. Vacío si no existe. */
  listar(carpeta: string): Promise<{ ruta: string; sha: string }[]>
  leer(ruta: string): Promise<{ sha: string; contenido: unknown }>
  /** El archivo tal cual, hasta 100 MB. */
  descargar(ruta: string): Promise<Blob>
  /** sha es el de la versión leída, o null si es un archivo nuevo. Lanza Conflicto si ya cambió. */
  escribir(ruta: string, contenido: unknown, sha: string | null): Promise<string>
}

const deBase64 = (texto: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(texto.replace(/\s/g, '')), (c) => c.charCodeAt(0)))

function aBase64(texto: string): string {
  let binario = ''
  for (const byte of new TextEncoder().encode(texto)) binario += String.fromCharCode(byte)
  return btoa(binario)
}

export function crearRepo(token: string, pedir: typeof fetch = (...datos) => fetch(...datos)): Repo {
  async function llamar(ruta: string, opciones: RequestInit = {}, acepta = 'application/vnd.github+json', espera = ESPERA_MAXIMA): Promise<Response> {
    // Un texto con espacios o comillas no es un token y ni siquiera cabe en la petición.
    if (!/^[\w.-]+$/.test(token)) throw new ErrorDeGitHub('token')
    let respuesta: Response
    try {
      respuesta = await pedir(`${BASE}/${ruta}`, {
        ...opciones,
        cache: 'no-store', // GitHub deja guardar las respuestas 60 s, y leeríamos datos viejos
        signal: AbortSignal.timeout(espera),
        headers: { Accept: acepta, Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      })
    } catch {
      throw new ErrorDeGitHub('sin señal')
    }
    if (respuesta.status === 401) throw new ErrorDeGitHub('token')
    if (respuesta.headers.get('x-ratelimit-remaining') === '0' && !respuesta.ok) throw new ErrorDeGitHub('github')
    if (respuesta.status === 403 || respuesta.status === 404) throw new ErrorDeGitHub('permiso')
    return respuesta
  }

  async function cuerpo<T>(respuesta: Response, leer: () => Promise<T>): Promise<T> {
    if (!respuesta.ok) throw new ErrorDeGitHub('github')
    return leer().catch(() => {
      throw new ErrorDeGitHub('sin señal') // la conexión se cortó a media descarga
    })
  }

  const rutaDe = (archivo: string) => `contents/${archivo.split('/').map(encodeURIComponent).join('/')}`

  return {
    async listar(carpeta) {
      const respuesta = await llamar('git/trees/HEAD?recursive=1')
      if (respuesta.status === 409) return [] // el repo aún no tiene archivos
      const { tree } = await cuerpo(respuesta, () => respuesta.json())
      return (tree as { path: string; type: string; sha: string }[])
        .filter((a) => a.type === 'blob' && a.path.startsWith(`${carpeta}/`))
        .map((a) => ({ ruta: a.path, sha: a.sha }))
    },
    async leer(archivo) {
      const respuesta = await llamar(rutaDe(archivo))
      const { sha, content } = await cuerpo(respuesta, () => respuesta.json())
      try {
        return { sha, contenido: JSON.parse(deBase64(content)) }
      } catch {
        throw new ErrorDeGitHub('github', `El archivo ${archivo} está dañado. No cambié nada.`)
      }
    },
    async descargar(archivo) {
      const respuesta = await llamar(rutaDe(archivo), {}, 'application/vnd.github.raw+json', ESPERA_DESCARGA)
      return cuerpo(respuesta, () => respuesta.blob())
    },
    async escribir(archivo, contenido, sha) {
      const respuesta = await llamar(rutaDe(archivo), {
        method: 'PUT',
        body: JSON.stringify({ message: 'Sincronizar datos', content: aBase64(JSON.stringify(contenido)), ...(sha && { sha }) }),
      })
      if (respuesta.status === 409 || respuesta.status === 422) throw new Conflicto()
      return (await cuerpo(respuesta, () => respuesta.json())).content.sha
    },
  }
}
