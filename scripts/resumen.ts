// Resume los exports de MacroFactor con las mismas reglas que usará la app.
// Uso: npm run resumen -- [--desde AAAA-MM-DD] [--hoy AAAA-MM-DD] archivo.xlsx [otro.xlsx]
// --desde hace un ensayo: finge que el año empezó antes y toma los días del Excel como asistencia.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { diasSinMarcar, fusionar, HISTORIAL_VACIO, seriesDe, type Historial } from '../src/excel/fusionar.ts'
import { ErrorDeExcel, leerExcel } from '../src/excel/leer.ts'
import { REGLAS, type Reglas } from '../src/reglas/config.ts'
import { calcularEstado, type Estado } from '../src/reglas/estado.ts'
import { lunesDe } from '../src/reglas/fechas.ts'
import { agruparSesiones, CALENTAMIENTO } from '../src/reglas/records.ts'
import { ZONAS, type Marca, type RecordPersonal, type TablaZonas, type Zona } from '../src/reglas/tipos.ts'

const PRIVADO = fileURLToPath(new URL('../privado', import.meta.url))
const NOMBRES: Record<Zona, string> = {
  pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', antebrazo: 'Antebrazo', trapecio: 'Trapecio', piernas: 'Piernas',
}
const TIPOS: Record<RecordPersonal['tipo'], string> = { peso: 'más peso', reps: 'más reps', '1rm': '1RM estimado' }

const numero = (n: number) => String(Math.round(n * 100) / 100)
const porcentaje = (n: number | null) => (n === null ? 'sin calcular' : `${numero(n * 100)} %`)
const tabla = (filas: string[][]) => {
  const anchos = filas[0].map((_, i) => Math.max(...filas.map((f) => f[i].length)))
  return filas.map((f) => `  ${f.map((celda, i) => celda.padEnd(anchos[i])).join('  ')}`.trimEnd())
}

function cambio(r: RecordPersonal): string {
  if (r.tipo === 'reps') return `${r.antes} -> ${r.ahora} reps${r.peso === null ? '' : ` con ${numero(r.peso)} kg`}`
  return `${numero(r.antes)} kg -> ${numero(r.ahora)} kg`
}

export function armarResumen(estado: Estado, historial: Historial, ensayo = false): string {
  const series = seriesDe(historial)
  const calentamiento = series.filter((s) => s.tipo === CALENTAMIENTO).length
  const cuenta = (tipo: RecordPersonal['tipo']) => estado.records.filter((r) => r.tipo === tipo).length
  const zonas = ZONAS.map((zona) => {
    const z = estado.zonas[zona]
    const listos = z.ejercicios.filter((e) => e.mejora !== null).length
    return [NOMBRES[zona], `nivel ${z.nivelVisible}`, `ganado ${z.nivelGanado}`, porcentaje(z.mejora),
      `${listos} de ${z.ejercicios.length} ejercicios con base${z.repsAltas ? ` (solo series de más de ${REGLAS.repsMaximas1RM} reps)` : ''}${z.diasActivos === null ? '' : `, ${z.diasActivos} días de cardio o deporte`}`]
  })
  return [
    ...(ensayo ? ['ENSAYO: no son tus datos oficiales.', ''] : []),
    `Resumen al ${estado.hoy}`,
    '',
    'EXCEL',
    `  ${Object.keys(historial.dias).length} días de entrenamiento, ${series.length - calentamiento} series que cuentan y ${calentamiento} de calentamiento`,
    `  ${new Set(series.map((s) => s.ejercicio)).size} ejercicios; sin zona: ${estado.ejerciciosSinZona.join(', ') || 'ninguno'}`,
    '',
    'GUERRERO',
    `  Forma ${estado.forma}, ${estado.puntos} puntos${estado.siguienteUmbral === null ? '' : ` (la siguiente forma pide ${estado.siguienteUmbral})`}`,
    `  Racha ${estado.racha}, mejor racha ${estado.mejorRacha}, aura ${porcentaje(estado.aura)}`,
    `  Niveles que restan las semanas incumplidas: ${estado.deuda}`,
    '',
    'SEMANAS',
    ...(estado.semanas.length > 0
      ? tabla(estado.semanas.map((s) => [`Semana ${s.numero}`, s.lunes, `${s.dias} de ${REGLAS.metaDias} días`, s.estado]))
      : ['  Aún no empieza la primera.']),
    '',
    'MÚSCULO',
    ...tabla(zonas),
    '',
    `RÉCORDS: ${estado.records.length} (${cuenta('peso')} de peso, ${cuenta('reps')} de reps y ${cuenta('1rm')} de 1RM)`,
    ...(estado.records.length > 0 ? tabla(estado.records.map((r) => [r.fecha, r.ejercicio, TIPOS[r.tipo], cambio(r)])) : []),
  ].join('\n')
}

type Fila = Record<string, string | number | boolean | null>
export function aCSV(filas: Fila[]): string {
  if (filas.length === 0) return ''
  const celda = (v: Fila[string]) => (/[",\n]/.test(String(v ?? '')) ? `"${String(v).replaceAll('"', '""')}"` : String(v ?? ''))
  return [Object.keys(filas[0]), ...filas.map((f) => Object.values(f))].map((f) => f.map(celda).join(',')).join('\n') + '\n'
}

function guardarTablas(estado: Estado, historial: Historial, reglas: Reglas, ensayo: boolean): string {
  const carpeta = join(PRIVADO, ensayo ? 'resumen-ensayo' : 'resumen')
  mkdirSync(carpeta, { recursive: true })
  const tablas: Record<string, Fila[]> = {
    semanas: estado.semanas.map(({ habitos: _, ...semana }) => semana),
    records: estado.records,
    sesiones: agruparSesiones(seriesDe(historial), reglas).map(({ series, ...s }) =>
      ({ ...s, series: series.map((x) => `${x.peso ?? 'sin peso'}x${x.reps}`).join(' ') })),
    zonas: ZONAS.flatMap((zona) => estado.zonas[zona].ejercicios.map((e) => ({ zona, ...e }))),
  }
  for (const [nombre, filas] of Object.entries(tablas)) writeFileSync(join(carpeta, `${nombre}.csv`), aCSV(filas))
  return carpeta
}

async function principal() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { desde: { type: 'string' }, hoy: { type: 'string' } } })
  if (positionals.length === 0) throw new ErrorDeExcel('Dime qué archivo leer: npm run resumen -- ~/Downloads/archivo.xlsx')
  for (const fecha of [values.desde, values.hoy]) {
    if (fecha && !/^\d{4}-\d\d-\d\d$/.test(fecha)) throw new ErrorDeExcel(`Escribe la fecha como AAAA-MM-DD, no "${fecha}".`)
  }

  let historial = HISTORIAL_VACIO
  for (const ruta of positionals) {
    const carga = await leerExcel(new Blob([readFileSync(ruta)]), basename(ruta))
    const f = fusionar(historial, carga)
    historial = f.historial
    console.log(`${basename(ruta)}: ${f.nuevos.length} días nuevos, ${f.cambiados.length} cambiados, ${f.ausentes.length} que ya no aparecen`)
  }

  const ensayo = values.desde !== undefined
  const reglas = ensayo ? { ...REGLAS, inicio: lunesDe(values.desde!) } : REGLAS
  // La asistencia oficial solo sale del botón de la app, que todavía no existe.
  const conEntrenamiento = diasSinMarcar(historial, [], reglas)
  const marcas: Marca[] = ensayo ? conEntrenamiento.map((fecha) => ({ fecha, creadaEl: fecha, origen: 'inicial' })) : []
  const zonas: TablaZonas = JSON.parse(readFileSync(join(PRIVADO, 'zonas-ejercicios.json'), 'utf8'))
  const ahora = values.hoy ? new Date(`${values.hoy}T18:00:00Z`) : new Date()
  const estado = calcularEstado({ marcas, historial, tabla: zonas }, ahora, reglas)

  console.log(`\n${armarResumen(estado, historial, ensayo)}`)
  if (!ensayo && conEntrenamiento.length > 0) console.log(`\nDías que la app te propondrá como asistencia: ${conEntrenamiento.join(', ')}`)
  console.log(`\nTablas para revisar: ${guardarTablas(estado, historial, reglas, ensayo)}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal().catch((error: unknown) => {
    const falta = (error as NodeJS.ErrnoException).code === 'ENOENT'
    if (!(error instanceof ErrorDeExcel) && !falta) throw error
    console.error(falta ? `No encuentro el archivo ${(error as NodeJS.ErrnoException).path}` : (error as Error).message)
    process.exitCode = 1
  })
}
