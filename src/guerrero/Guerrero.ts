import gsap from 'gsap'
import { Application, Assets, Buffer, BufferUsage, Container, Mesh, MeshGeometry, Shader, Texture } from 'pixi.js'
import { ALTO, ANCHO, crearAura, crearFondo, crearParticulas, crearRayos, type Aura, type Efecto } from './efectos'
import { calcularMezcla, crearRejilla, uvMusculoso } from './malla'
import { CUERPO, PELO } from './shaders'
import type { Zona } from '../reglas/tipos'
import type { DatosZonas, Niveles, Rejilla } from './tipos'

const CAPAS = ['delgado', 'musculoso', 'pelo', 'ojos', 'silueta'] as const
type Capa = (typeof CAPAS)[number]

const SEGUNDOS_POR_RESPIRO = 4
const DURACION_PARPADEO = 0.16
const PARTICULAS = 80

export class ArteFaltante extends Error {
  constructor(readonly archivo: string) {
    super(`Falta la imagen ${archivo}`)
  }
}

export class SinGrafica extends Error {
  constructor() {
    super('Este teléfono no pudo dibujar a tu guerrero.')
  }
}

/** Da la dirección de cada archivo del arte; puede ser un blob: guardado en el teléfono. */
export type FuenteDeArte = (archivo: string) => string | Promise<string>

async function cargarArte(fuente: FuenteDeArte) {
  const respuesta = await fetch(await fuente('zonas.json')).catch(() => null)
  if (!respuesta?.ok) throw new ArteFaltante('zonas.json')
  const datos = (await respuesta.json()) as DatosZonas
  const pares = await Promise.all(
    CAPAS.map(async (capa) => {
      const textura = await Promise.resolve(fuente(`${capa}.webp`))
        // Una dirección blob: no trae extensión; sin parser, Pixi no sabe que es una imagen.
        .then((src) => Assets.load<Texture>({ src, parser: 'texture' }))
        .catch(() => null)
      if (!textura) throw new ArteFaltante(`${capa}.webp`)
      return [capa, textura] as const
    }),
  )
  return { datos, texturas: Object.fromEntries(pares) as Record<Capa, Texture> }
}

export class Guerrero {
  private readonly app = new Application()
  private readonly figura = new Container()
  private readonly rejilla: Rejilla
  private readonly fondo = crearFondo()
  private readonly rayos = crearRayos()
  private readonly particulas = crearParticulas(PARTICULAS)
  private efectos: Efecto[] = []
  private auras: Aura[] = []
  private readonly niveles: Record<string, number> = {}
  private cuerpo!: Mesh<MeshGeometry, Shader>
  private pelo!: Mesh<MeshGeometry, Shader>
  private mezcla!: Buffer
  private observador?: ResizeObserver
  private parpadeo = { valor: 0 }
  private proximoParpadeo?: gsap.core.Tween
  private tiempo = 0
  private tiempoEfectos = 0
  private msPorCuadro = 1000 / 60
  private intensidad = 0.5
  private conRayos = false
  private reducido = false
  private pausado = false
  private destruido = false

  private constructor(private readonly datos: DatosZonas) {
    this.rejilla = crearRejilla(datos.campo.cols, datos.campo.filas)
  }

  static async crear(contenedor: HTMLElement, fuente: FuenteDeArte): Promise<Guerrero> {
    const { datos, texturas } = await cargarArte(fuente)
    const guerrero = new Guerrero(datos)
    await guerrero.iniciar(contenedor, texturas)
    return guerrero
  }

  private async iniciar(contenedor: HTMLElement, texturas: Record<Capa, Texture>) {
    await this.app.init({
      // En lista, para que no intente otro motor: el de respaldo no sabe dibujar mallas.
      preference: ['webgl'],
      resizeTo: contenedor,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
    }).catch(() => {
      throw new SinGrafica()
    })
    this.app.canvas.setAttribute('role', 'img')
    this.app.canvas.setAttribute('aria-label', 'Tu guerrero')
    this.app.canvas.addEventListener('webglcontextrestored', () => this.redibujar())
    contenedor.appendChild(this.app.canvas)

    this.crearCuerpo(texturas)
    this.crearPelo(texturas)
    const trasera = crearAura(texturas.silueta, 'trasera', this.rejilla)
    const delantera = crearAura(texturas.silueta, 'delantera', this.rejilla)
    this.auras = [trasera, delantera]
    this.efectos = [trasera, delantera, this.particulas, this.rayos]
    this.figura.addChild(
      trasera.vista, this.cuerpo, this.pelo, delantera.vista, this.particulas.vista, this.rayos.vista,
    )
    this.app.stage.addChild(this.fondo.vista, this.figura)
    this.mostrarEfectos()

    this.app.renderer.on('resize', this.acomodar)
    this.observador = new ResizeObserver(() => this.app.queueResize())
    this.observador.observe(contenedor)
    this.acomodar()

    this.app.ticker.add((reloj) => {
      // Se promedia el tiempo y no la velocidad: promediar velocidades infla el resultado.
      this.msPorCuadro += (reloj.elapsedMS - this.msPorCuadro) * 0.05
      const segundos = reloj.deltaMS / 1000
      this.tiempo += segundos
      this.tiempoEfectos += segundos * (this.reducido ? 0.2 : 1)
      this.actualizar()
    })
    this.programarParpadeo()
  }

  private crearCuerpo(texturas: Record<Capa, Texture>) {
    const inicial = calcularMezcla(this.rejilla, this.datos, {})
    const geometria = new MeshGeometry({
      positions: inicial.posiciones,
      uvs: this.rejilla.posiciones,
      indices: this.rejilla.indices,
    })
    const usage = BufferUsage.VERTEX | BufferUsage.COPY_DST
    const parejas = new Buffer({ data: uvMusculoso(this.rejilla, this.datos.campo), usage })
    this.mezcla = new Buffer({ data: inicial.mezcla, usage })
    geometria.addAttribute('aUVMusculoso', { buffer: parejas, format: 'float32x2' })
    geometria.addAttribute('aMezcla', { buffer: this.mezcla, format: 'float32' })

    this.cuerpo = new Mesh({
      geometry: geometria,
      shader: Shader.from({
        gl: CUERPO,
        resources: {
          uDelgado: texturas.delgado.source,
          uMusculoso: texturas.musculoso.source,
          uOjos: texturas.ojos.source,
          vida: { uRespiro: { value: 0, type: 'f32' }, uParpadeo: { value: 0, type: 'f32' } },
        },
      }),
    })
    this.cuerpo.scale.set(ANCHO, ALTO)
  }

  private crearPelo(texturas: Record<Capa, Texture>) {
    this.pelo = new Mesh({
      geometry: new MeshGeometry({
        positions: new Float32Array(this.rejilla.posiciones),
        uvs: new Float32Array(this.rejilla.posiciones),
        indices: this.rejilla.indices,
      }),
      shader: Shader.from({
        gl: PELO,
        resources: {
          uPelo: texturas.pelo.source,
          vida: {
            uRespiro: { value: 0, type: 'f32' },
            uTiempo: { value: 0, type: 'f32' },
            uViento: { value: 1, type: 'f32' },
            uCabeza: { value: new Float32Array(this.datos.cabeza), type: 'vec4<f32>' },
          },
        },
      }),
    })
    this.pelo.scale.set(ANCHO, ALTO)
  }

  /** Los brazos no llegan a la orilla, así que se aprovecha el ancho; arriba queda aire para el aura. */
  private acomodar = () => {
    const { width, height } = this.app.screen
    this.fondo.ajustar(width, height)
    const escala = Math.min(width / (ANCHO * 0.76), height / (ALTO * 1.07))
    this.figura.scale.set(escala)
    this.figura.position.set((width - ANCHO * escala) / 2, (height - ALTO * escala) / 2)
  }

  private actualizar() {
    const respiro = Math.sin((this.tiempo * 2 * Math.PI) / SEGUNDOS_POR_RESPIRO) * (this.reducido ? 1 / 3 : 1)
    const cuerpo = this.cuerpo.shader!.resources.vida.uniforms
    cuerpo.uRespiro = respiro
    cuerpo.uParpadeo = this.parpadeo.valor
    const pelo = this.pelo.shader!.resources.vida.uniforms
    pelo.uRespiro = respiro
    pelo.uTiempo = this.tiempo
    pelo.uViento = this.reducido ? 0 : 1
    for (const efecto of this.efectos) efecto.actualizar(this.tiempoEfectos, this.intensidad)
  }

  /** En pausa nadie dibuja solo: cada cambio se muestra al momento. */
  private redibujar() {
    this.actualizar()
    if (this.pausado) this.app.render()
  }

  private mostrarEfectos() {
    this.particulas.vista.visible = !this.reducido
    this.rayos.vista.visible = this.conRayos && !this.reducido
  }

  private programarParpadeo() {
    this.proximoParpadeo = gsap.delayedCall(gsap.utils.random(3, 6), () => {
      gsap.to(this.parpadeo, { valor: 1, duration: DURACION_PARPADEO / 2, yoyo: true, repeat: 1, ease: 'sine.inOut' })
      this.programarParpadeo()
    })
  }

  private aplicarNiveles = () => {
    if (this.destruido) return
    const m = calcularMezcla(this.rejilla, this.datos, this.niveles as Niveles)
    this.cuerpo.geometry.positions = m.posiciones
    this.mezcla.data = m.mezcla
    for (const aura of this.auras) aura.deformar(m.posiciones)
    this.redibujar()
  }

  /** Lleva las zonas indicadas a su nivel; las demás se quedan como estaban. */
  fijarNiveles(niveles: Niveles, segundos = 1.2) {
    const destino = Object.fromEntries(
      (Object.entries(niveles) as [Zona, number][]).map(([zona, n]) => [zona, Number.isFinite(n) ? n : 0]),
    )
    for (const zona of Object.keys(destino)) this.niveles[zona] ??= 0
    // Solo se detienen las zonas indicadas; las demás terminan su propia transición.
    gsap.killTweensOf(this.niveles, Object.keys(destino).join(','))
    if (segundos <= 0) {
      Object.assign(this.niveles, destino)
      this.aplicarNiveles()
      return
    }
    gsap.to(this.niveles, { ...destino, duration: segundos, ease: 'power2.inOut', onUpdate: this.aplicarNiveles })
  }

  /** Niveles que se ven en este instante, también a media transición. */
  nivelesActuales(): Niveles {
    // GSAP guarda datos propios en el objeto que anima; aquí solo salen los números.
    return Object.fromEntries(Object.entries(this.niveles).filter(([, n]) => typeof n === 'number'))
  }

  fijarMovimientoReducido(activo: boolean) {
    this.reducido = activo
    this.mostrarEfectos()
    this.redibujar()
  }

  /** De 0 a 1. */
  fijarAura(intensidad: number) {
    this.intensidad = gsap.utils.clamp(0, 1, Number.isFinite(intensidad) ? intensidad : 0)
    this.redibujar()
  }

  auraActual() {
    return this.intensidad
  }

  fijarRayos(activo: boolean) {
    this.conRayos = activo
    this.mostrarEfectos()
    this.redibujar()
  }

  visibles() {
    return { particulas: this.particulas.vista.visible, rayos: this.rayos.vista.visible }
  }

  /** Detiene la animación, por ejemplo cuando la app no está a la vista. */
  pausar(activo: boolean) {
    this.pausado = activo
    this.proximoParpadeo?.paused(activo)
    if (activo) this.app.stop()
    else this.app.start()
  }

  /** Dónde quedó la ilustración dentro del lienzo, en píxeles de pantalla. */
  encuadre() {
    const { x, y } = this.figura.position
    return { x, y, ancho: ANCHO * this.figura.scale.x, alto: ALTO * this.figura.scale.y }
  }

  fps() {
    return Math.round(1000 / Math.max(1, this.msPorCuadro))
  }

  destruir() {
    if (this.destruido) return
    this.destruido = true
    gsap.killTweensOf(this.niveles)
    gsap.killTweensOf(this.parpadeo)
    this.proximoParpadeo?.kill()
    this.observador?.disconnect()
    for (const malla of [this.cuerpo, this.pelo]) {
      malla.geometry.destroy()
      malla.shader?.destroy()
    }
    for (const efecto of this.efectos) efecto.destruir()
    this.app.destroy({ removeView: true }, { children: true })
    this.fondo.destruir()
  }
}
