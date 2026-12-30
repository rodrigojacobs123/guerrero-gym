import { REGLAS, type Reglas } from './config.ts'
import { ZONAS, type Fecha, type Marca, type MusculoZona, type Sesion, type TablaZonas, type Zona } from './tipos.ts'

const MARGEN = 1e-9
type Medida = { fecha: Fecha; rm: number }

/** Base: lo mejor de las primeras sesiones y de todo lo anterior al inicio. */
function baseDe(medidas: Medida[], reglas: Reglas): number {
  return Math.max(...medidas.filter((m, i) => i < reglas.sesionesParaBase || m.fecha < reglas.inicio).map((m) => m.rm))
}

/** Mejora de un ejercicio hasta una fecha; null si todavía no completa sus primeras sesiones. */
function mejoraHasta(medidas: Medida[], fecha: Fecha, reglas: Reglas): number | null {
  const hastaHoy = medidas.filter((m) => m.fecha <= fecha)
  if (hastaHoy.length < reglas.sesionesParaBase) return null
  return Math.max(...hastaHoy.map((m) => m.rm)) / baseDe(hastaHoy, reglas) - 1
}

function musculoDeZona(sesiones: Sesion[], reglas: Reglas): MusculoZona {
  const porEjercicio = new Map<string, Medida[]>()
  for (const { ejercicio, fecha, mejor1RM } of sesiones) {
    const medidas = porEjercicio.get(ejercicio) ?? []
    porEjercicio.set(ejercicio, medidas)
    if (mejor1RM !== null) medidas.push({ fecha, rm: mejor1RM })
  }

  // Se revisa cada fecha y se guarda el máximo: entrenar peor o probar algo nuevo no quita nivel.
  let mejora: number | null = null
  const historia: MusculoZona['historia'] = []
  for (const fecha of new Set(sesiones.map((s) => s.fecha))) {
    const mejores = [...porEjercicio.values()]
      .map((medidas) => mejoraHasta(medidas, fecha, reglas))
      .filter((m) => m !== null)
      .sort((a, b) => b - a)
      .slice(0, reglas.ejerciciosPorZona)
    if (mejores.length === 0) continue
    mejora = Math.max(mejora ?? 0, mejores.reduce((a, b) => a + b, 0) / mejores.length)
    historia.push({ fecha, mejora })
  }

  const ultima = sesiones.at(-1)?.fecha
  const ultimoDia = sesiones.filter((s) => s.fecha === ultima)
  return {
    nivelGanado: reglas.mejorasPorNivel.filter((minimo) => (mejora ?? 0) >= minimo - MARGEN).length,
    mejora,
    historia,
    ejercicios: [...porEjercicio].map(([ejercicio, medidas]) => ({
      ejercicio, sesiones: medidas.length, mejora: mejoraHasta(medidas, ultima!, reglas),
    })),
    repsAltas: ultimoDia.some((s) => s.pesoMaximo !== null) && ultimoDia.every((s) => s.mejor1RM === null),
    diasActivos: null,
  }
}

/** Días distintos con cardio u otro deporte desde el inicio. El gym solo no cuenta. */
export function diasDePiernas(marcas: Marca[], reglas: Reglas = REGLAS): number {
  const activas = marcas.filter((m) => m.fecha >= reglas.inicio && m.actividades?.some((a) => a !== 'gym'))
  return new Set(activas.map((m) => m.fecha)).size
}

/** Nivel ganado de las 8 zonas. Espera las sesiones por fecha, como las da agruparSesiones. */
export function calcularMusculo(sesiones: Sesion[], tabla: TablaZonas, marcas: Marca[] = [], reglas: Reglas = REGLAS): Record<Zona, MusculoZona> {
  const deZona = (zona: Zona) => sesiones.filter(({ ejercicio }) => {
    const destino = Object.hasOwn(tabla, ejercicio) ? tabla[ejercicio] : undefined
    return destino?.zona === zona && !destino.soloRecords
  })
  const musculo = Object.fromEntries(ZONAS.map((zona) => [zona, musculoDeZona(deZona(zona), reglas)])) as Record<Zona, MusculoZona>
  // Las piernas crecen por dos caminos y cuenta el que vaya más adelante.
  const diasActivos = diasDePiernas(marcas, reglas)
  const porDias = reglas.diasPorNivelPiernas.filter((minimo) => diasActivos >= minimo).length
  musculo.piernas = { ...musculo.piernas, diasActivos, nivelGanado: Math.max(musculo.piernas.nivelGanado, porDias) }
  return musculo
}
