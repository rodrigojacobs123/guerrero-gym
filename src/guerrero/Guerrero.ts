import gsap from 'gsap'
import { Application, Container } from 'pixi.js'
import type { Vista } from '../datos/arte'
import type { Zona } from '../reglas/tipos'
import { cargarArte, Cuerpo, soltarArte, type Arte, type FuenteDeArte } from './Cuerpo'
import { ALTO, ANCHO, crearEfectos, crearFondo } from './efectos'
import { FORMAS_VISUALES, type NumeroDeForma } from './formas'
import type { Niveles } from './tipos'

export { ArteFaltante, type FuenteDeArte } from './Cuerpo'

const SEGUNDOS_POR_RESPIRO = 4
const DURACION_PARPADEO = 0.16
/** Dar la vuelta completa: la mitad para angostarse y la mitad para volver. */
const SEGUNDOS_DE_GIRO = 0.5

export class SinGrafica extends Error {
  constructor() {
    super('Este teléfono no pudo dibujar a tu guerrero.')
  }
}

export class Guerrero {
  private readonly app = new Application()
  private readonly figura = new Container()
  private readonly fondo = crearFondo()
  private forma: NumeroDeForma = 1
  private efectos = crearEfectos(FORMAS_VISUALES[0])
  private readonly niveles: Record<string, number> = {}
  private cuerpo: Cuerpo
  /** Ya abierto, esperando a que el guerrero termine de angostarse. */
  private enEspera?: Arte
  /** 1 de cara a la pantalla, 0 de canto. */
  private readonly giro = { valor: 1 }
  private turno: Promise<void> = Promise.resolve()
  private observador?: ResizeObserver
  private parpadeo = { valor: 0 }
  private proximoParpadeo?: gsap.core.Tween
  private tiempo = 0
  private tiempoEfectos = 0
  private msPorCuadro = 1000 / 60
  private intensidad = 0.5
  private conRayos = false
  private contraluz = 0
  private reducido = false
  private pausado = false
  private destruido = false

  private constructor(arte: Arte) {
    this.cuerpo = new Cuerpo(arte, FORMAS_VISUALES[0])
  }

  static async crear(contenedor: HTMLElement, { fuente, vista }: { fuente: FuenteDeArte; vista: Vista }): Promise<Guerrero> {
    const guerrero = new Guerrero(await cargarArte(fuente, vista))
    await guerrero.iniciar(contenedor)
    return guerrero
  }

  private async iniciar(contenedor: HTMLElement) {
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

    this.figura.addChild(this.efectos.detras, this.cuerpo.capa, this.efectos.delante)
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

  /** Los brazos no llegan a la orilla, así que se aprovecha el ancho; arriba queda aire para el aura. */
  private acomodar = () => {
    if (this.destruido) return
    const { width, height } = this.app.screen
    this.fondo.ajustar(width, height)
    const escala = Math.min(width / (ANCHO * 0.76), height / (ALTO * 1.07))
    // De canto nunca llega a cero: una figura sin ancho no se puede dibujar.
    const ancho = escala * (this.reducido ? 1 : Math.max(0.02, this.giro.valor))
    this.figura.scale.set(ancho, escala)
    this.figura.alpha = this.reducido ? this.giro.valor : 1
    this.figura.position.set((width - ANCHO * ancho) / 2, (height - ALTO * escala) / 2)
  }

  private actualizar() {
    const respiro = Math.sin((this.tiempo * 2 * Math.PI) / SEGUNDOS_POR_RESPIRO) * (this.reducido ? 1 / 3 : 1)
    // Al dar la vuelta el aura estalla un poco; con movimiento reducido se funde junto con el cuerpo.
    const intensidad = this.reducido
      ? this.intensidad * this.giro.valor
      : this.intensidad + (1 - this.intensidad) * (1 - this.giro.valor) * 0.8
    this.cuerpo.actualizar({
      segundos: this.tiempo,
      segundosEfectos: this.tiempoEfectos,
      respiro,
      viento: this.reducido ? 0 : 1,
      parpadeo: this.parpadeo.valor,
      intensidad,
    })
    this.efectos.actualizar(this.tiempoEfectos, intensidad)
  }

  /** En pausa nadie dibuja solo: cada cambio se muestra al momento. */
  private redibujar() {
    // Al cambiar de arte, la pantalla todavía puede hablarle al guerrero anterior.
    if (this.destruido) return
    this.actualizar()
    if (this.pausado) this.app.render()
  }

  private mostrarEfectos() {
    if (this.destruido) return
    const { particulas, rayos } = this.efectos
    particulas.vista.visible = !this.reducido
    rayos.vista.visible = !this.reducido && (this.conRayos || FORMAS_VISUALES[this.forma - 1].rayosPorMinuto > 0)
    rayos.fijarTormenta(this.conRayos)
  }

  private programarParpadeo() {
    this.proximoParpadeo = gsap.delayedCall(gsap.utils.random(3, 6), () => {
      gsap.to(this.parpadeo, { valor: 1, duration: DURACION_PARPADEO / 2, yoyo: true, repeat: 1, ease: 'sine.inOut' })
      this.programarParpadeo()
    })
  }

  private aplicarNiveles = () => {
    if (this.destruido) return
    this.cuerpo.aplicarNiveles(this.niveles as Niveles)
    this.redibujar()
  }

  /** Lo que está mostrando ahora, no lo que se le pidió. */
  vistaActual(): Vista {
    return this.cuerpo.vista
  }

  /** Le da la vuelta. Si ya está girando, espera su turno. Falla sin cambiar nada si falta el arte. */
  cambiarVista(fuente: FuenteDeArte, vista: Vista, segundos = SEGUNDOS_DE_GIRO): Promise<void> {
    const paso = this.turno.then(() => this.girar(fuente, vista, segundos / 2))
    this.turno = paso.catch(() => {})
    return paso
  }

  private async girar(fuente: FuenteDeArte, vista: Vista, mitad: number) {
    if (this.destruido || vista === this.cuerpo.vista) return
    const arte = await cargarArte(fuente, vista)
    if (this.destruido) return soltarArte(arte)
    this.enEspera = arte
    await this.llevarGiro(0, mitad)
    this.enEspera = undefined
    this.ponerCuerpo(arte)
    await this.llevarGiro(1, mitad)
  }

  private ponerCuerpo(arte: Arte) {
    const anterior = this.cuerpo
    this.cuerpo = new Cuerpo(arte, FORMAS_VISUALES[this.forma - 1])
    this.cuerpo.fijarContraluz(this.contraluz)
    this.figura.addChildAt(this.cuerpo.capa, this.figura.getChildIndex(anterior.capa))
    anterior.destruir()
    this.aplicarNiveles()
  }

  /** Abre el dibujo de otra forma sin mostrarlo. Lo que devuelve la pone en escena al momento. */
  async prepararForma(fuente: FuenteDeArte, forma: NumeroDeForma): Promise<() => void> {
    const arte = await cargarArte(fuente, 'frente')
    if (this.destruido) {
      soltarArte(arte)
      return () => {}
    }
    this.enEspera = arte
    return () => {
      if (this.destruido || this.enEspera !== arte) return
      this.enEspera = undefined
      this.ponerCuerpo(arte)
      this.fijarForma(forma)
    }
  }

  /** 0 con sus colores, 1 como silueta a contraluz. */
  fijarContraluz(valor: number) {
    if (this.destruido) return
    this.contraluz = valor
    this.cuerpo.fijarContraluz(valor)
    this.redibujar()
  }

  /** 0 con el fondo de siempre, 1 a oscuras. */
  oscurecer(valor: number) {
    if (this.destruido) return
    this.fondo.vista.alpha = 1 - valor
    this.redibujar()
  }

  private llevarGiro(valor: 0 | 1, segundos: number): Promise<void> {
    return new Promise((listo) => {
      gsap.to(this.giro, {
        valor,
        duration: segundos,
        ease: valor ? 'power2.out' : 'power2.in',
        onUpdate: () => {
          this.acomodar()
          this.redibujar()
        },
        onComplete: listo,
      })
    })
  }

  /** Lleva las zonas indicadas a su nivel; las demás se quedan como estaban. */
  fijarNiveles(niveles: Niveles, segundos = 1.2) {
    if (this.destruido) return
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
    this.acomodar()
    this.redibujar()
  }

  /** Cambia la energía que lo rodea. El dibujo del cuerpo se cambia aparte. */
  fijarForma(forma: NumeroDeForma) {
    if (this.destruido || forma === this.forma) return
    this.forma = forma
    this.efectos.destruir()
    this.efectos = crearEfectos(FORMAS_VISUALES[forma - 1])
    this.cuerpo.fijarForma(FORMAS_VISUALES[forma - 1])
    this.figura.addChildAt(this.efectos.detras, 0)
    this.figura.addChild(this.efectos.delante)
    this.mostrarEfectos()
    this.redibujar()
  }

  formaActual() {
    return this.forma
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
    return { particulas: this.efectos.particulas.vista.visible, rayos: this.efectos.rayos.vista.visible }
  }

  /** Detiene la animación, por ejemplo cuando la app no está a la vista. */
  pausar(activo: boolean) {
    if (this.destruido) return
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
    gsap.killTweensOf(this.giro)
    this.proximoParpadeo?.kill()
    this.observador?.disconnect()
    this.cuerpo.destruir()
    if (this.enEspera) soltarArte(this.enEspera)
    this.efectos.destruir()
    this.app.destroy({ removeView: true }, { children: true })
    this.fondo.destruir()
  }
}
