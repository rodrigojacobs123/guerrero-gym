import {
  Color, Container, Graphics, Mesh, MeshGeometry, Particle, ParticleContainer, Rectangle, Shader, Sprite, Texture,
} from 'pixi.js'
import { FORMAS_VISUALES, type EfectosDeForma } from './formas'
import { conMargen, MARGEN } from './malla'
import { AURA, COLUMNA, MANTO } from './shaders'
import type { Rejilla } from './tipos'

export const ANCHO = 1024
export const ALTO = 1536
const AZUL = '#2F7BFF'
const NUCLEO = '#9CC8FF'

export interface Aura extends Efecto {
  /** Sigue al cuerpo cuando cambia de tamaño. */
  deformar(posiciones: Float32Array): void
  fijarForma(forma: EfectosDeForma): void
}

export interface Efecto {
  vista: Container
  /** `segundos` es el tiempo total de animación; `intensidad` va de 0 a 1. */
  actualizar(segundos: number, intensidad: number): void
  destruir(): void
}

/** Los colores de una forma, como los pide un shader. */
const colores = ({ aura, nucleo, borde }: EfectosDeForma) => {
  const vec3 = (color: string) => ({ value: new Float32Array(new Color(color).toRgbArray()), type: 'vec3<f32>' as const })
  return { uColorAura: vec3(aura), uColorNucleo: vec3(nucleo), uColorBorde: vec3(borde ?? aura) }
}

function resplandor(lado: number, tonos: [number, string][]): Texture {
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = lado
  const ctx = lienzo.getContext('2d')!
  const degradado = ctx.createRadialGradient(lado / 2, lado / 2, 0, lado / 2, lado / 2, lado / 2)
  for (const [parada, color] of tonos) degradado.addColorStop(parada, color)
  ctx.fillStyle = degradado
  ctx.fillRect(0, 0, lado, lado)
  return Texture.from(lienzo)
}

export function crearFondo() {
  const textura = resplandor(256, [[0, '#16244f'], [0.45, '#0c1430'], [1, '#070a14']])
  const vista = new Sprite(textura)
  return {
    vista,
    ajustar(ancho: number, alto: number) {
      vista.setSize(ancho, alto)
    },
    destruir: () => textura.destroy(true),
  }
}

export function crearAura(silueta: Texture, capa: 'trasera' | 'delantera', rejilla: Rejilla): Aura {
  const shader = Shader.from({
    gl: AURA,
    resources: {
      uSilueta: silueta.source,
      aura: {
        uTiempo: { value: 0, type: 'f32' },
        uIntensidad: { value: 0, type: 'f32' },
        uFuerza: { value: capa === 'trasera' ? 1 : 0.25, type: 'f32' },
        uMargen: { value: MARGEN, type: 'f32' },
        uSoloOrilla: { value: capa === 'delantera' ? 1 : 0, type: 'f32' },
        uAltura: { value: 1, type: 'f32' },
        uDensidad: { value: 1, type: 'f32' },
        ...colores(FORMAS_VISUALES[0]),
      },
    },
  })
  const geometry = new MeshGeometry({
    positions: conMargen(rejilla, rejilla.posiciones),
    uvs: conMargen(rejilla, rejilla.posiciones),
    indices: rejilla.indices,
  })
  const vista = new Mesh({ geometry, shader })
  vista.scale.set(ANCHO, ALTO)
  vista.blendMode = capa === 'trasera' ? 'normal' : 'add'
  // La capa delantera va desfasada: si no, parecería la misma llama repetida.
  const desfase = capa === 'trasera' ? 0 : 31

  return {
    vista,
    actualizar(segundos, intensidad) {
      const valores = shader.resources.aura.uniforms
      valores.uTiempo = segundos + desfase
      valores.uIntensidad = intensidad
    },
    deformar(posiciones) {
      geometry.positions = conMargen(rejilla, posiciones)
    },
    fijarForma(forma) {
      const valores = shader.resources.aura.uniforms
      for (const [nombre, { value }] of Object.entries(colores(forma))) valores[nombre] = value
      valores.uAltura = forma.altura
      valores.uDensidad = forma.densidad
    },
    destruir() {
      geometry.destroy()
      shader.destroy()
    },
  }
}

export function crearParticulas({ particulas: cantidad, aura, nucleo }: EfectosDeForma): Efecto {
  const textura = resplandor(32, [[0, '#ffffffff'], [0.3, `${nucleo}cc`], [1, `${aura}00`]])
  const vista = new ParticleContainer<Particle>({
    texture: textura,
    boundsArea: new Rectangle(0, 0, ANCHO, ALTO),
    dynamicProperties: { position: true, color: true },
    blendMode: 'add',
  })
  const semillas = Array.from({ length: cantidad }, () => {
    const tamano = 0.25 + Math.random() * 0.7
    return {
      x: ANCHO * (0.16 + Math.random() * 0.68),
      y: ALTO * (0.35 + Math.random() * 0.62),
      sube: 260 + Math.random() * 420,
      vida: 2.5 + Math.random() * 3.5,
      fase: Math.random(),
      vaiven: 12 + Math.random() * 26,
      particula: new Particle({
        texture: textura, anchorX: 0.5, anchorY: 0.5, scaleX: tamano, scaleY: tamano, alpha: 0,
      }),
    }
  })
  vista.addParticle(...semillas.map((s) => s.particula))

  return {
    vista,
    actualizar(segundos, intensidad) {
      for (const s of semillas) {
        // Cada partícula repite su propio recorrido: no se crea ni se borra ninguna.
        const avance = (segundos / s.vida + s.fase) % 1
        s.particula.x = s.x + Math.sin(avance * 7 + s.fase * 20) * s.vaiven
        s.particula.y = s.y - avance * s.sube
        s.particula.alpha = Math.sin(avance * Math.PI) * intensidad
      }
    },
    destruir: () => textura.destroy(true),
  }
}

const DURACION_RAYO = 0.12

export interface Rayos extends Efecto {
  /** Muchos seguidos, por ejemplo al marcar un día. */
  fijarTormenta(activa: boolean): void
}

export function crearRayos({ rayosPorMinuto }: EfectosDeForma): Rayos {
  const vista = new Graphics()
  vista.blendMode = 'add'
  let nacio = -1
  let proximo = 0
  let tormenta = false

  const dibujar = () => {
    const lado = Math.random() < 0.5 ? -1 : 1
    const desde = { x: ANCHO / 2 + lado * (170 + Math.random() * 130), y: 220 + Math.random() * 700 }
    const hasta = { x: ANCHO / 2 + lado * (120 + Math.random() * 230), y: desde.y + 220 + Math.random() * 260 }
    const tramos = 9
    const puntos = Array.from({ length: tramos + 1 }, (_, i) => {
      const t = i / tramos
      const quiebre = i === 0 || i === tramos ? 0 : (Math.random() - 0.5) * 74
      return { x: desde.x + (hasta.x - desde.x) * t + quiebre, y: desde.y + (hasta.y - desde.y) * t + quiebre * 0.3 }
    })
    vista.clear()
    for (const [width, color, alpha] of [[20, AZUL, 0.22], [8, NUCLEO, 0.55], [3, '#ffffff', 1]] as const)
      vista.poly(puntos, false).stroke({ width, color, alpha, join: 'round', cap: 'round' })
  }

  return {
    vista,
    actualizar(segundos, intensidad) {
      if (!vista.visible) return
      if (segundos >= proximo) {
        dibujar()
        nacio = segundos
        proximo = segundos + (tormenta
          ? 0.35 + Math.random() * (1.6 - intensidad)
          : (60 / rayosPorMinuto) * (0.5 + Math.random()))
      }
      const edad = (segundos - nacio) / DURACION_RAYO
      vista.alpha = edad >= 0 && edad < 1 ? 1 - edad * edad : 0
    },
    fijarTormenta(activa) {
      if (activa && !tormenta) proximo = 0
      tormenta = activa
    },
    destruir: () => {},
  }
}

/** Un rectángulo de luz, en píxeles de la ilustración. */
function crearVelo(gl: typeof COLUMNA, forma: EfectosDeForma, [x, y, ancho, alto]: [number, number, number, number]): Efecto {
  const shader = Shader.from({
    gl,
    resources: { velo: { uTiempo: { value: 0, type: 'f32' }, uIntensidad: { value: 0, type: 'f32' }, ...colores(forma) } },
  })
  const esquinas = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1])
  const geometry = new MeshGeometry({ positions: esquinas, uvs: esquinas.slice(), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) })
  const vista = new Mesh({ geometry, shader })
  vista.position.set(x, y)
  vista.scale.set(ancho, alto)
  return {
    vista,
    actualizar(segundos, intensidad) {
      shader.resources.velo.uniforms.uTiempo = segundos
      shader.resources.velo.uniforms.uIntensidad = intensidad
    },
    destruir() {
      geometry.destroy()
      shader.destroy()
    },
  }
}

const RADIO_HALO = 262
const VUELTA = Math.PI * 2

function crearHalo({ aura, nucleo, borde, halo }: EfectosDeForma): Efecto {
  const vista = new Graphics()
  vista.position.set(ANCHO / 2, 292)
  vista.blendMode = 'add'
  const arco = (radio: number, desde: number, hasta: number, grueso: number) => {
    for (const [width, color, alpha] of [[grueso * 5, borde ?? aura, 0.16], [grueso * 2.2, aura, 0.5], [grueso, nucleo, 1]] as const) {
      vista.beginPath().moveTo(Math.cos(desde) * radio, Math.sin(desde) * radio)
        .arc(0, 0, radio, desde, hasta).stroke({ width, color, alpha, cap: 'round' })
    }
  }
  if (halo === 'completo') {
    arco(RADIO_HALO, 0, VUELTA, 7)
    arco(RADIO_HALO - 34, 0, VUELTA, 2.5)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * VUELTA
      const [largo, grueso] = i % 3 ? [16, 3] : [34, 6]
      vista.beginPath().moveTo(Math.cos(a) * (RADIO_HALO - 24), Math.sin(a) * (RADIO_HALO - 24))
        .lineTo(Math.cos(a) * (RADIO_HALO + largo), Math.sin(a) * (RADIO_HALO + largo))
        .stroke({ width: grueso, color: nucleo, cap: 'round' })
    }
  } else {
    // Tres pedazos desiguales: todavía no se completa.
    arco(RADIO_HALO, 0.09 * VUELTA, 0.36 * VUELTA, 7)
    arco(RADIO_HALO + 12, 0.42 * VUELTA, 0.6 * VUELTA, 5)
    arco(RADIO_HALO - 6, 0.67 * VUELTA, 1.01 * VUELTA, 7)
  }
  return {
    vista,
    actualizar(segundos, intensidad) {
      vista.rotation = segundos * 0.06
      vista.alpha = (0.45 + 0.55 * intensidad) * (0.9 + 0.1 * Math.sin(segundos * 1.8))
    },
    destruir: () => {},
  }
}

/** Todo lo que rodea al guerrero y cambia con la forma, menos el aura que sigue su contorno. */
export function crearEfectos(forma: EfectosDeForma) {
  const particulas = crearParticulas(forma)
  const rayos = crearRayos(forma)
  const atras: Efecto[] = []
  if (forma.columna) atras.push(crearVelo(COLUMNA, forma, [ANCHO * 0.14, ALTO * -0.45, ANCHO * 0.72, ALTO * 1.45]))
  if (forma.halo !== 'no') atras.push(crearHalo(forma))
  if (forma.manto) atras.push(crearVelo(MANTO, forma, [ANCHO * 0.1, ALTO * 0.42, ANCHO * 0.8, ALTO * 0.56]))
  const detras = new Container({ children: atras.map((e) => e.vista) })
  const delante = new Container({ children: [particulas.vista, rayos.vista] })
  const todos = [...atras, particulas, rayos]
  return {
    detras,
    delante,
    particulas,
    rayos,
    actualizar(segundos: number, intensidad: number) {
      for (const efecto of todos) efecto.actualizar(segundos, intensidad)
    },
    destruir() {
      for (const capa of [detras, delante]) capa.destroy({ children: true })
      for (const efecto of todos) efecto.destruir()
    },
  }
}
