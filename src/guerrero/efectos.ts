import {
  Color, Container, Graphics, Mesh, MeshGeometry, Particle, ParticleContainer, Rectangle, Shader, Sprite, Texture,
} from 'pixi.js'
import { conMargen, MARGEN } from './malla'
import { AURA } from './shaders'
import type { Rejilla } from './tipos'

export const ANCHO = 1024
export const ALTO = 1536
const AZUL = '#2F7BFF'
const NUCLEO = '#9CC8FF'

export interface Aura extends Efecto {
  /** Sigue al cuerpo cuando cambia de tamaño. */
  deformar(posiciones: Float32Array): void
}

export interface Efecto {
  vista: Container
  /** `segundos` es el tiempo total de animación; `intensidad` va de 0 a 1. */
  actualizar(segundos: number, intensidad: number): void
  destruir(): void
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
        uColorAura: { value: new Float32Array(new Color(AZUL).toRgbArray()), type: 'vec3<f32>' },
        uColorNucleo: { value: new Float32Array(new Color(NUCLEO).toRgbArray()), type: 'vec3<f32>' },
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
    destruir() {
      geometry.destroy()
      shader.destroy()
    },
  }
}

export function crearParticulas(cantidad: number): Efecto {
  const textura = resplandor(32, [[0, '#ffffffff'], [0.3, '#9cc8ffcc'], [1, '#2f7bff00']])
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

export function crearRayos(): Efecto {
  const vista = new Graphics()
  vista.blendMode = 'add'
  let nacio = -1
  let proximo = 0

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
        proximo = segundos + 0.35 + Math.random() * (1.6 - intensidad)
      }
      const edad = (segundos - nacio) / DURACION_RAYO
      vista.alpha = edad >= 0 && edad < 1 ? 1 - edad * edad : 0
    },
    destruir: () => {},
  }
}
