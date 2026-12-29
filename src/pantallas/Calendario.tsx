import { useMemo, useState } from 'react'
import { fechaLarga, mesYAnio, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { DetalleSemana } from '../componentes/DetalleSemana'
import { Icono } from '../componentes/Iconos'
import { aDatos } from '../datos/acciones'
import { REGLAS } from '../reglas/config'
import { lunesDe, sumarDias } from '../reglas/fechas'
import type { Fecha, Semana } from '../reglas/tipos'
import './Calendario.css'

const ESTADOS: Record<Semana['estado'], string> = {
  cumplida: 'Cumplida', incumplida: 'Incumplida', pendiente: 'Pendiente', 'en curso': 'En curso',
}
const mover = (mes: string, meses: number) => {
  const [anio, numero] = mes.split('-').map(Number)
  return new Date(Date.UTC(anio, numero - 1 + meses, 1)).toISOString().slice(0, 7)
}
const mayuscula = (texto: string) => texto[0].toUpperCase() + texto.slice(1)

export function Calendario({ soloVer }: { soloVer?: boolean }) {
  const { estado, guardado, hoy } = usarGuerrero()
  const { marcas, habitos = [] } = useMemo(() => aDatos(guardado), [guardado])
  const marcados = useMemo(() => new Set(marcas.map((m) => m.fecha)), [marcas])
  const actual = hoy < REGLAS.inicio ? REGLAS.inicio.slice(0, 7) : hoy.slice(0, 7)
  const [mes, setMes] = useState(actual)
  const [elegida, setElegida] = useState<Fecha>(lunesDe(hoy))

  const semanas: Fecha[] = []
  for (let lunes = lunesDe(`${mes}-01`); lunes.slice(0, 7) <= mes; lunes = sumarDias(lunes, 7))
    if (lunes >= lunesDe(REGLAS.inicio)) semanas.push(lunes)

  // Al cambiar de mes se ve la última semana vivida, si la elegida ya no está en la tabla.
  const visibles = estado.semanas.filter((s) => semanas.includes(s.lunes))
  const detalle = visibles.find((s) => s.lunes === elegida) ?? visibles.at(-1)

  return (
    <section className="pantalla calendario">
      <header>
        <h1>{mayuscula(mesYAnio(`${mes}-01`))}</h1>
        <button type="button" className="icono" aria-label="Mes anterior" disabled={mes <= REGLAS.inicio.slice(0, 7)} onClick={() => setMes(mover(mes, -1))}>
          <Icono nombre="anterior" />
        </button>
        <button type="button" className="icono" aria-label="Mes siguiente" disabled={mes >= actual} onClick={() => setMes(mover(mes, 1))}>
          <Icono nombre="siguiente" />
        </button>
      </header>

      <table>
        <thead>
          <tr>
            {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => <th key={d} scope="col">{d}</th>)}
            <td />
          </tr>
        </thead>
        <tbody>
          {semanas.map((lunes) => {
            const semana = estado.semanas.find((s) => s.lunes === lunes)
            return (
              <tr key={lunes} data-estado={semana?.estado}>
                {Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((fecha) => (
                  <td key={fecha} aria-label={`${fechaLarga(fecha)}, ${marcados.has(fecha) ? 'marcado' : fecha > hoy ? 'por venir' : 'sin marcar'}`}
                    aria-current={fecha === hoy ? 'date' : undefined}
                    data-marcado={marcados.has(fecha) || undefined} data-pasado={fecha < hoy || undefined} data-otro={fecha.slice(0, 7) !== mes || undefined}>
                    <span>{Number(fecha.slice(8))}</span>
                  </td>
                ))}
                <td className="resultado">
                  {semana && (
                    <button type="button" aria-pressed={semana === detalle} onClick={() => setElegida(lunes)}
                      aria-label={`Semana del ${fechaLarga(lunes)}, ${semana.dias} de ${REGLAS.metaDias}, ${ESTADOS[semana.estado]}`}>
                      <strong>{semana.dias}/{REGLAS.metaDias}</strong> {ESTADOS[semana.estado]}
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {detalle && <DetalleSemana key={detalle.lunes} semana={detalle} marcas={marcas} habitos={habitos} soloVer={soloVer} />}

      <h2>{plural(estado.racha, 'semana', 'semanas')} de racha</h2>
      <p className="tenue">Tu mejor racha: {plural(estado.mejorRacha, 'semana', 'semanas')}</p>
    </section>
  )
}
