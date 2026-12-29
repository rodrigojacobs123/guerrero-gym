import type { Historial } from '../excel/fusionar.ts'
import type { Guardado, RegistroMarca } from './tipos.ts'

/** Texto igual para contenidos iguales, sin importar el orden de las claves. */
export function comoTexto(valor: unknown): string {
  return JSON.stringify(valor, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
}

/** Por cada clave se queda el registro más reciente. Un empate se resuelve igual en todos los equipos. */
function masRecientes<T>(a: Record<string, T>, b: Record<string, T>, momento: (v: T) => string): Record<string, T> {
  const juntos = { ...a }
  for (const [clave, otro] of Object.entries(b)) {
    const propio = Object.hasOwn(juntos, clave) ? juntos[clave] : undefined
    const orden = (v: T) => momento(v) + comoTexto(v)
    if (!propio || orden(otro) > orden(propio)) juntos[clave] = otro
  }
  return juntos
}

function unirHistoriales(a: Historial, b: Historial): Historial {
  const dias = masRecientes(a.dias, b.dias, (d) => d.exportado)
  const decisiones = masRecientes(a.decisiones, b.decisiones, (d) => d.cambiada)
  for (const [fecha, decision] of Object.entries(decisiones)) {
    if (!Object.hasOwn(dias, fecha)) continue
    if (decision.momento < dias[fecha].exportado) delete decisiones[fecha] // volvió en un export posterior
    else if (decision.accion === 'borrar') delete dias[fecha]
  }
  const desde = new Map<string, string>()
  for (const e of [...a.exports, ...b.exports]) {
    const previo = desde.get(e.exportado)
    desde.set(e.exportado, previo && previo < e.desde ? previo : e.desde)
  }
  const exports = [...desde].map(([exportado, d]) => ({ desde: d, exportado })).sort((x, y) => (x.exportado < y.exportado ? -1 : 1))
  return { dias, exports, decisiones }
}

/** Junta dos copias sin perder cambios. Da lo mismo en cualquier orden y se puede repetir. */
export function unir(a: Guardado, b: Guardado): Guardado {
  // Restaurar reemplaza: si se uniera, lo más nuevo de la otra copia regresaría solo.
  if (a.restaurado !== b.restaurado) return (a.restaurado ?? '') > (b.restaurado ?? '') ? a : b
  const primera = [a.cargaInicial, b.cargaInicial].filter((c) => c !== null).sort()[0] ?? null
  // Los días previos se confirman una sola vez: si se repitió en otro equipo, solo valen los de la primera.
  const marcasDe = (g: Guardado) => g.cargaInicial === primera ? g.marcas
    : Object.fromEntries(Object.entries(g.marcas).filter(([, m]) => m.origen !== 'inicial'))
  // Y el botón manda sobre ellos, también cuando se usó para deshacer.
  const orden = (m: RegistroMarca) => (m.origen === 'boton' ? '1' : '0') + m.cambiada
  return {
    version: 1,
    marcas: masRecientes(marcasDe(a), marcasDe(b), orden),
    historial: unirHistoriales(a.historial, b.historial),
    zonas: masRecientes(a.zonas, b.zonas, (z) => z.cambiada),
    habitos: masRecientes(a.habitos, b.habitos, (h) => h.cambiada),
    registros: masRecientes(a.registros, b.registros, (r) => r.cambiada),
    cargaInicial: primera,
    ...(a.restaurado && { restaurado: a.restaurado }),
  }
}
