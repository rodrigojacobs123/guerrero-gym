import { useId, useMemo, useState } from 'react'
import { describirRecord, diaYMes, kg, NOMBRE_ZONA, plural, porcentaje } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { Grafica, type Linea } from '../componentes/Grafica'
import { puntosDeEjercicio } from '../datos/series'
import { seriesDe } from '../excel/fusionar'
import { REGLAS } from '../reglas/config'
import type { Estado } from '../reglas/estado'
import { agruparSesiones } from '../reglas/records'
import { ZONAS, type RecordPersonal, type Sesion, type Zona } from '../reglas/tipos'
import './Records.css'

const NIVELES = REGLAS.mejorasPorNivel.length

export function Records({ irASubir }: { irASubir?: () => void }) {
  const { estado, guardado } = usarGuerrero()
  const [abierta, setAbierta] = useState<Zona | null>(null)
  const sesiones = useMemo(() => agruparSesiones(seriesDe(guardado.historial)), [guardado.historial])

  const sinExcel = (
    <>
      <p>Aquí verás cómo avanza cada ejercicio y cada zona. {irASubir ? 'Sube tu Excel de MacroFactor para empezar.' : 'Adelanta una semana para empezar.'}</p>
      {irASubir && <button type="button" className="principal" onClick={irASubir}>Subir mi primer Excel</button>}
    </>
  )
  // Las piernas también crecen con cardio: ese avance se ve aunque no haya Excel.
  if (!sesiones.length && !estado.zonas.piernas.diasActivos) return (
    <section className="pantalla records">
      <h1>Récords</h1>
      {sinExcel}
    </section>
  )

  return (
    <section className="pantalla records">
      <h1>Récords</h1>
      <h2>Tus zonas</h2>
      <p className="tenue">Así crece tu guerrero. Toca una zona para ver su avance.</p>
      <ul className="zonas">
        {ZONAS.map((zona) => (
          <FilaZona key={zona} zona={zona} musculo={estado.zonas[zona]} abierta={abierta === zona}
            alTocar={() => setAbierta(abierta === zona ? null : zona)} />
        ))}
      </ul>
      {sesiones.length ? <PorEjercicio sesiones={sesiones} records={estado.records} /> : sinExcel}
    </section>
  )
}

type PropsZona = { zona: Zona; musculo: Estado['zonas'][Zona]; abierta: boolean; alTocar: () => void }

function FilaZona({ zona, musculo, abierta, alTocar }: PropsZona) {
  const { nivelGanado, nivelVisible, mejora, ejercicios, diasActivos } = musculo
  const avance = mejora !== null ? porcentaje(mejora) : diasActivos !== null ? plural(diasActivos, 'día', 'días') : ejercicios.length ? 'Sin base' : 'Sin datos'
  return (
    <li>
      <button type="button" aria-expanded={abierta} aria-label={`${NOMBRE_ZONA[zona]}, nivel ${nivelVisible} de ${NIVELES}, ${avance}`} onClick={alTocar}>
        <span>{NOMBRE_ZONA[zona]}</span>
        <span className="niveles">
          {Array.from({ length: NIVELES }, (_, i) => (
            <i key={i} data-nivel={i < nivelVisible ? 'visible' : i < nivelGanado ? 'restado' : undefined} />
          ))}
        </span>
        <span className="avance">{avance}</span>
      </button>
      {abierta && <DetalleZona zona={zona} musculo={musculo} />}
    </li>
  )
}

/** Las líneas de la gráfica son los niveles: del 0 hasta el que sigue del alcanzado. */
const lineasDeNivel = (mejora: number): Linea[] => [0, ...REGLAS.mejorasPorNivel]
  .map((valor, nivel) => ({ valor, texto: `Nivel ${nivel}` }))
  .filter((_, nivel, todas) => nivel < 2 || mejora >= todas[nivel - 1].valor)
  .concat(mejora > REGLAS.mejorasPorNivel.at(-1)! ? [{ valor: mejora, texto: '' }] : [])

/** Cuántos días lleva y cuántos faltan para el siguiente nivel. */
function avancePorDias(dias: number): string {
  const nivel = REGLAS.diasPorNivelPiernas.findIndex((minimo) => dias < minimo)
  const lleva = `${plural(dias, 'día', 'días')} de cardio o deporte.`
  if (nivel < 0) return `${lleva} Ya tienes el nivel más alto.`
  const faltan = REGLAS.diasPorNivelPiernas[nivel] - dias
  return `${lleva} ${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan} para el nivel ${nivel + 1}.`
}

function DetalleZona({ zona, musculo }: Pick<PropsZona, 'zona' | 'musculo'>) {
  const { nivelGanado, nivelVisible, mejora, historia, ejercicios, repsAltas, diasActivos } = musculo
  const conBase = ejercicios.filter((e) => e.mejora !== null).length
  const resta = nivelGanado - nivelVisible
  return (
    <div className="detalle">
      {diasActivos !== null && (
        <>
          <p>{avancePorDias(diasActivos)}</p>
          <p className="tenue">También crecen con tus ejercicios de pierna. Cuenta el que te dé más nivel.</p>
        </>
      )}
      {ejercicios.length > 0
        ? <p>{conBase} de {ejercicios.length === 1 ? '1 ejercicio ya tiene base' : `${ejercicios.length} ejercicios ya tienen base`}</p>
        : diasActivos === null && <p>Todavía no hay ejercicios con peso para esta zona.</p>}
      {mejora === null && ejercicios.length > 0 && <p className="tenue">La base se fija con tus primeras {REGLAS.sesionesParaBase} sesiones de cada ejercicio. Lo que mejores después sube el nivel.</p>}
      {resta > 0 && <p>Ganaste el nivel {nivelGanado}. Las semanas incumplidas le restan {resta}; cada semana cumplida recupera 1.</p>}
      {repsAltas && <p className="nota">Tus últimas series pasaron de {REGLAS.repsMaximas1RM} reps: así no se puede estimar tu 1RM ni subir de nivel.</p>}
      {mejora !== null && (
        <Grafica nombre={`Mejora de ${NOMBRE_ZONA[zona].toLowerCase()}`} puntos={historia.map((h) => ({ fecha: h.fecha, valor: h.mejora }))}
          formato={porcentaje} lineas={lineasDeNivel(mejora)} />
      )}
    </div>
  )
}

function PorEjercicio({ sesiones, records }: { sesiones: Sesion[]; records: RecordPersonal[] }) {
  const id = useId()
  const ejercicios = useMemo(() => [...new Set(sesiones.map((s) => s.ejercicio))].sort((a, b) => a.localeCompare(b)), [sesiones])
  const [ejercicio, setEjercicio] = useState(sesiones.at(-1)!.ejercicio)
  const { unidad, puntos } = useMemo(() => puntosDeEjercicio(sesiones, ejercicio), [sesiones, ejercicio])
  const suyos = records.filter((r) => r.ejercicio === ejercicio).reverse()

  return (
    <>
      <h2>Por ejercicio</h2>
      <div className="elegir-zona">
        <label htmlFor={id}>Ejercicio</label>
        <select id={id} value={ejercicio} onChange={(e) => setEjercicio(e.target.value)}>
          {ejercicios.map((e) => <option key={e}>{e}</option>)}
        </select>
      </div>
      <p className="tenue">{unidad === 'kg' ? '1RM estimado de cada sesión' : 'Mejores reps de cada sesión'}</p>
      {puntos.length > 0
        ? <Grafica key={ejercicio} nombre={`${unidad === 'kg' ? '1RM estimado' : 'Mejores reps'} de ${ejercicio}`} puntos={puntos}
            formato={unidad === 'kg' ? kg : (n) => plural(n, 'rep', 'reps')} />
        : <p>Con más de {REGLAS.repsMaximas1RM} reps no se puede estimar tu 1RM, así que aún no hay gráfica.</p>}

      <h3>{suyos.length ? plural(suyos.length, 'récord', 'récords') : 'Aún sin récords'}</h3>
      {suyos.length === 0 && <p className="tenue">Cuentan desde el {diaYMes(REGLAS.inicio)}, cuando superes una sesión anterior.</p>}
      <ul className="lista">
        {suyos.map((r) => <li key={r.fecha + r.tipo}>{describirRecord(r)} <span className="tenue">{diaYMes(r.fecha)}</span></li>)}
      </ul>
    </>
  )
}
