import type { Datos } from '../reglas/estado.ts'
import { puedeDeshacer, puedeMarcar } from '../reglas/asistencia.ts'
import { REGLAS } from '../reglas/config.ts'
import { fechaMexico, instante } from '../reglas/fechas.ts'
import type { Fecha, Marca, Zona } from '../reglas/tipos.ts'
import type { Guardado, RegistroMarca } from './tipos.ts'

const vigentes = (g: Guardado): Marca[] => Object.values(g.marcas)
  .filter((m) => !m.borrada)
  .map(({ fecha, creadaEl, origen }) => ({ fecha, creadaEl, origen }))
  .sort((a, b) => a.fecha.localeCompare(b.fecha))

/** Lo que pide calcularEstado. */
export function aDatos(g: Guardado): Datos {
  const tabla = Object.fromEntries(Object.entries(g.zonas).map(([ejercicio, { cambiada: _, ...zona }]) => [ejercicio, zona]))
  return { marcas: vigentes(g), historial: g.historial, tabla }
}

const conMarca = (g: Guardado, marca: RegistroMarca): Guardado => ({ ...g, marcas: { ...g.marcas, [marca.fecha]: marca } })

/** Devuelve lo mismo que recibió si ese día no se puede marcar. */
export function marcar(g: Guardado, fecha: Fecha, ahora: Date): Guardado {
  const hoy = fechaMexico(ahora)
  if (!puedeMarcar(fecha, hoy, vigentes(g))) return g
  const cambiada = instante(ahora, g.marcas[fecha]?.cambiada)
  return conMarca(g, { fecha, creadaEl: hoy, origen: 'boton', cambiada, borrada: false })
}

export function deshacer(g: Guardado, fecha: Fecha, ahora: Date): Guardado {
  if (!puedeDeshacer(fecha, fechaMexico(ahora), vigentes(g))) return g
  const marca = g.marcas[fecha]
  return conMarca(g, { ...marca, cambiada: instante(ahora, marca.cambiada), borrada: true })
}

/** Una sola vez, al estrenar la app: los días de gym desde el inicio, antes de tener el botón. */
export function confirmarDiasPrevios(g: Guardado, fechas: Fecha[], ahora: Date): Guardado {
  if (g.cargaInicial) return g
  const hoy = fechaMexico(ahora)
  const ocupados = new Set(vigentes(g).map((m) => m.fecha))
  return fechas
    .filter((f) => f >= REGLAS.inicio && f <= hoy && !ocupados.has(f))
    .reduce<Guardado>((previo, fecha) => conMarca(previo, {
      fecha, creadaEl: hoy, origen: 'inicial', cambiada: instante(ahora, g.marcas[fecha]?.cambiada), borrada: false,
    }), { ...g, cargaInicial: ahora.toISOString() })
}

export function asignarZona(g: Guardado, ejercicio: string, zona: Zona | null, ahora: Date): Guardado {
  const anterior = Object.hasOwn(g.zonas, ejercicio) ? g.zonas[ejercicio] : undefined
  return { ...g, zonas: { ...g.zonas, [ejercicio]: { ...anterior, zona, cambiada: instante(ahora, anterior?.cambiada) } } }
}
