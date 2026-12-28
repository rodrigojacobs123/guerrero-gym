import { Buffer, BufferUsage, Container, ImageSource, Mesh, MeshGeometry, Shader, Texture } from 'pixi.js'
import type { Vista } from '../datos/arte'
import { ALTO, ANCHO, crearAura, type Aura } from './efectos'
import type { EfectosDeForma } from './formas'
import { calcularMezcla, crearRejilla, uvMusculoso } from './malla'
import { CUERPO, PELO } from './shaders'
import type { DatosZonas, Niveles, Rejilla } from './tipos'

type Capa = 'delgado' | 'musculoso' | 'pelo' | 'silueta' | 'ojos'
const CAPAS: Record<Vista, Capa[]> = {
  frente: ['delgado', 'musculoso', 'pelo', 'silueta', 'ojos'],
  espalda: ['delgado', 'musculoso', 'pelo', 'silueta'],
}

export class ArteFaltante extends Error {
  constructor(readonly archivo: string) {
    super(`Falta la imagen ${archivo}`)
  }
}

/** Entrega cada archivo del arte. Falla o no da nada si no lo tiene. */
export type FuenteDeArte = (archivo: string) => Blob | Promise<Blob>

export interface Arte {
  vista: Vista
  datos: DatosZonas
  texturas: Partial<Record<Capa, Texture>>
}

/** Casi negro azulado: la silueta se recorta contra el aura sin verse como un hueco. */
const SOMBRA = [0.02, 0.03, 0.08]

async function cargarTextura(imagen: Blob): Promise<Texture> {
  const resource = await createImageBitmap(imagen)
  return new Texture({ source: new ImageSource({ resource, alphaMode: 'premultiply-alpha-on-upload' }) })
}

/** Son 6 MB por imagen ya abierta: se sueltan a mano en vez de esperar a que el navegador lo haga. */
export function soltarArte({ texturas }: Pick<Arte, 'texturas'>) {
  for (const textura of Object.values(texturas)) {
    const imagen = textura.source.resource as ImageBitmap
    textura.destroy(true)
    imagen.close()
  }
}

export async function cargarArte(fuente: FuenteDeArte, vista: Vista): Promise<Arte> {
  const abrir = async <T>(archivo: string, leer: (contenido: Blob) => Promise<T>): Promise<T> => {
    try {
      return await leer(await fuente(archivo))
    } catch {
      throw new ArteFaltante(archivo)
    }
  }
  const datos = await abrir('zonas.json', async (b) => JSON.parse(await b.text()) as DatosZonas)
  const texturas: Arte['texturas'] = {}
  const intentos = await Promise.allSettled(CAPAS[vista].map(async (capa) => {
    texturas[capa] = await abrir(`${capa}.webp`, cargarTextura)
  }))
  const fallo = intentos.find((i) => i.status === 'rejected')
  if (fallo) {
    soltarArte({ texturas })
    throw fallo.reason
  }
  return { vista, datos, texturas }
}

export interface Instante {
  segundos: number
  segundosEfectos: number
  respiro: number
  viento: number
  parpadeo: number
  intensidad: number
}

/** Una vista del guerrero: cuerpo, pelo y las dos capas de aura que siguen su contorno. */
export class Cuerpo {
  readonly capa = new Container()
  private readonly rejilla: Rejilla
  private readonly cuerpo: Mesh<MeshGeometry, Shader>
  private readonly pelo: Mesh<MeshGeometry, Shader>
  private readonly mezcla: Buffer
  private readonly auras: Aura[]

  constructor(private readonly arte: Arte, forma: EfectosDeForma) {
    const { datos, texturas } = arte
    this.rejilla = crearRejilla(datos.campo.cols, datos.campo.filas)
    const inicial = calcularMezcla(this.rejilla, datos, {})
    const usage = BufferUsage.VERTEX | BufferUsage.COPY_DST
    this.mezcla = new Buffer({ data: inicial.mezcla, usage })

    const geometria = new MeshGeometry({
      positions: inicial.posiciones,
      uvs: this.rejilla.posiciones,
      indices: this.rejilla.indices,
    })
    const parejas = new Buffer({ data: uvMusculoso(this.rejilla, datos.campo), usage })
    geometria.addAttribute('aUVMusculoso', { buffer: parejas, format: 'float32x2' })
    geometria.addAttribute('aMezcla', { buffer: this.mezcla, format: 'float32' })
    this.cuerpo = new Mesh({
      geometry: geometria,
      shader: Shader.from({
        gl: CUERPO,
        resources: {
          uDelgado: texturas.delgado!.source,
          uMusculoso: texturas.musculoso!.source,
          uOjos: (texturas.ojos ?? Texture.EMPTY).source,
          vida: { uRespiro: { value: 0, type: 'f32' }, uParpadeo: { value: 0, type: 'f32' } },
        },
      }),
    })
    this.pelo = new Mesh({
      geometry: new MeshGeometry({
        positions: new Float32Array(this.rejilla.posiciones),
        uvs: new Float32Array(this.rejilla.posiciones),
        indices: this.rejilla.indices,
      }),
      shader: Shader.from({
        gl: PELO,
        resources: {
          uPelo: texturas.pelo!.source,
          vida: {
            uRespiro: { value: 0, type: 'f32' },
            uTiempo: { value: 0, type: 'f32' },
            uViento: { value: 1, type: 'f32' },
            uCabeza: { value: new Float32Array(datos.cabeza), type: 'vec4<f32>' },
          },
        },
      }),
    })
    for (const malla of [this.cuerpo, this.pelo]) malla.scale.set(ANCHO, ALTO)

    const trasera = crearAura(texturas.silueta!, 'trasera', this.rejilla)
    const delantera = crearAura(texturas.silueta!, 'delantera', this.rejilla)
    this.auras = [trasera, delantera]
    this.fijarForma(forma)
    this.capa.addChild(trasera.vista, this.cuerpo, this.pelo, delantera.vista)
  }

  get vista() {
    return this.arte.vista
  }

  fijarForma(forma: EfectosDeForma) {
    for (const aura of this.auras) aura.fijarForma(forma)
  }

  /** 0 con sus colores, 1 como silueta a contraluz. El aura no se oscurece. */
  fijarContraluz(valor: number) {
    const tono = SOMBRA.map((s) => 1 + (s - 1) * valor)
    for (const malla of [this.cuerpo, this.pelo]) malla.tint = tono
  }

  aplicarNiveles(niveles: Niveles) {
    const m = calcularMezcla(this.rejilla, this.arte.datos, niveles)
    this.cuerpo.geometry.positions = m.posiciones
    this.mezcla.data = m.mezcla
    for (const aura of this.auras) aura.deformar(m.posiciones)
  }

  actualizar({ segundos, segundosEfectos, respiro, viento, parpadeo, intensidad }: Instante) {
    const cuerpo = this.cuerpo.shader!.resources.vida.uniforms
    cuerpo.uRespiro = respiro
    // De espaldas no hay párpados que cerrar.
    cuerpo.uParpadeo = this.arte.texturas.ojos ? parpadeo : 0
    const pelo = this.pelo.shader!.resources.vida.uniforms
    pelo.uRespiro = respiro
    pelo.uTiempo = segundos
    pelo.uViento = viento
    for (const aura of this.auras) aura.actualizar(segundosEfectos, intensidad)
  }

  destruir() {
    for (const malla of [this.cuerpo, this.pelo]) {
      malla.geometry.destroy(true)
      malla.shader?.destroy()
    }
    for (const aura of this.auras) aura.destruir()
    this.capa.destroy({ children: true })
    soltarArte(this.arte)
  }
}
