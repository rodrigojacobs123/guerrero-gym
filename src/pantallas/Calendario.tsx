import { useMemo, useState } from 'react'
import { fechaLarga, mesYAnio, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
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

export function Calendario() {
  const { estado, guardado, hoy } = usarGuerrero()
  const marcados = useMemo(() => new Set(aDatos(guardado).marcas.map((m) => m.fecha)), [guardado])
  const actual = hoy < REGLAS.inicio ? REGLAS.inicio.slice(0, 7) : hoy.slice(0, 7)
  const [mes, setMes] = useState(actual)

  const semanas: Fecha[] = []
  for (let lunes = lunesDe(`${mes}-01`); lunes.slice(0, 7) <= mes; lunes = sumarDias(lunes, 7))
    if (lunes >= lunesDe(REGLAS.inicio)) semanas.push(lunes)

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
                  {semana && <><strong>{semana.dias}/{REGLAS.metaDias}</strong> {ESTADOS[semana.estado]}</>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <h2>{plural(estado.racha, 'semana', 'semanas')} de racha</h2>
      <p className="tenue">Tu mejor racha: {plural(estado.mejorRacha, 'semana', 'semanas')}</p>
    </section>
  )
}
