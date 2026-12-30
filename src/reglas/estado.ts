import { seriesDe, type Historial } from '../excel/fusionar.ts'
import { evaluarSemanas } from './asistencia.ts'
import { REGLAS, type Reglas } from './config.ts'
import { fechaMexico } from './fechas.ts'
import { calcularMusculo } from './musculo.ts'
import { calcularProgreso, intensidadAura, type Progreso } from './progreso.ts'
import { agruparSesiones, calcularRecords } from './records.ts'
import { ZONAS, type Fecha, type Habito, type Marca, type MusculoZona, type RecordPersonal, type Semana, type TablaZonas, type Zona } from './tipos.ts'

/** Lo único que se guarda. Todo lo demás se calcula. */
export type Datos = { marcas: Marca[]; historial: Historial; tabla: TablaZonas; habitos?: Habito[] }

export type Estado = Progreso & {
  hoy: Fecha
  semanas: Semana[]
  /** De ejercicio. */
  diasEstaSemana: number
  /** Cuánto va de la semana, de 0 a 1: el promedio del ejercicio y los hábitos. */
  avance: number
  /** De 0 a 1. */
  aura: number
  records: RecordPersonal[]
  /** nivelVisible es el ganado menos la deuda por semanas incumplidas. */
  zonas: Record<Zona, MusculoZona & { nivelVisible: number }>
  /** No están en la tabla: hay que preguntar a qué zona van. */
  ejerciciosSinZona: string[]
}

export type Cambios = {
  records: RecordPersonal[]
  zonas: { zona: Zona; antes: number; ahora: number }[]
  forma: { antes: number; ahora: number } | null
}

/** Función pura: con los mismos datos y la misma hora siempre da lo mismo. */
export function calcularEstado({ marcas, historial, tabla, habitos = [] }: Datos, ahora: Date, reglas: Reglas = REGLAS): Estado {
  const hoy = fechaMexico(ahora, reglas)
  const semanas = evaluarSemanas(marcas, hoy, reglas, habitos)
  const progreso = calcularProgreso(semanas, reglas)
  const enCurso = semanas.at(-1)
  const diasEstaSemana = enCurso?.dias ?? 0
  const avances = [{ dias: diasEstaSemana, meta: reglas.metaDias }, ...(enCurso?.habitos ?? [])].map((x) => Math.min(x.dias, x.meta) / x.meta)
  const avance = avances.reduce((a, b) => a + b, 0) / avances.length
  const sesiones = agruparSesiones(seriesDe(historial), reglas)
  const musculo = calcularMusculo(sesiones, tabla, marcas, reglas)
  return {
    ...progreso,
    hoy,
    semanas,
    diasEstaSemana,
    avance,
    aura: intensidadAura(avance, progreso.racha, reglas),
    records: calcularRecords(sesiones, reglas),
    zonas: Object.fromEntries(ZONAS.map((zona) => [
      zona, { ...musculo[zona], nivelVisible: Math.max(0, musculo[zona].nivelGanado - progreso.deuda) },
    ])) as Estado['zonas'],
    ejerciciosSinZona: [...new Set(sesiones.map((s) => s.ejercicio))].filter((e) => !Object.hasOwn(tabla, e)).sort(),
  }
}

// Hay como máximo un récord de cada tipo por ejercicio y día. El valor no entra en la clave:
// un export viejo puede cambiar 49.896 por 49.895 kg y eso no es un récord nuevo.
const claveDe = (r: RecordPersonal) => JSON.stringify([r.fecha, r.ejercicio, r.tipo])

/** Qué cambió al cargar un Excel: récords nuevos, zonas que se ven distintas y forma. */
export function compararEstados(antes: Estado, ahora: Estado): Cambios {
  const conocidos = new Set(antes.records.map(claveDe))
  return {
    records: ahora.records.filter((r) => !conocidos.has(claveDe(r))),
    zonas: ZONAS
      .map((zona) => ({ zona, antes: antes.zonas[zona].nivelVisible, ahora: ahora.zonas[zona].nivelVisible }))
      .filter((z) => z.antes !== z.ahora),
    forma: antes.forma === ahora.forma ? null : { antes: antes.forma, ahora: ahora.forma },
  }
}
