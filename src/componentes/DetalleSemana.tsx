import { useState } from 'react'
import { diaSemana, enLista, fechaLarga, nombrarActividades, NOMBRE_ACTIVIDAD } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { puedeCambiarActividades } from '../datos/acciones'
import { REGLAS } from '../reglas/config'
import { sumarDias } from '../reglas/fechas'
import { ACTIVIDADES, type Actividad, type Fecha, type Habito, type Marca, type Semana } from '../reglas/tipos'

type Props = { semana: Semana; marcas: Marca[]; habitos: Habito[]; soloVer?: boolean }

/** Qué se cumplió esa semana, qué falló y qué ejercicio se hizo cada día. */
export function DetalleSemana({ semana, marcas, habitos, soloVer }: Props) {
  const { hoy } = usarGuerrero()
  const [corrigiendo, setCorrigiendo] = useState<Fecha | null>(null)
  const cuentas = [
    { id: '', nombre: 'Ejercicio', dias: semana.dias, meta: REGLAS.metaDias },
    ...semana.habitos.map((h) => ({ ...h, nombre: habitos.find((otro) => otro.id === h.id)!.nombre })),
  ]
  const faltan = cuentas.filter((c) => c.dias < c.meta)
  const deLaSemana = marcas.filter((m) => m.fecha >= semana.lunes && m.fecha <= sumarDias(semana.lunes, 6))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
  const titulo = `Semana del ${fechaLarga(semana.lunes)}`

  return (
    <section className="detalle" aria-label={titulo}>
      <h2>{titulo}</h2>
      {semana.estado === 'incumplida' && (
        <p className="nota">Falló: {enLista.format(faltan.map((c) => `${c.id ? c.nombre : 'ejercicio'} (${c.dias} de ${c.meta})`))}.</p>
      )}
      <ul>
        {cuentas.map(({ id, nombre, dias, meta }) => (
          <li key={id} data-cumplido={dias >= meta || undefined}><span>{nombre}</span><strong>{dias}/{meta}</strong></li>
        ))}
      </ul>
      {deLaSemana.length > 0 && (
        <>
          <h3>Tu ejercicio</h3>
          <ul>
            {deLaSemana.map((marca) => corrigiendo === marca.fecha
              ? <li key={marca.fecha}><Corregir marca={marca} alCerrar={() => setCorrigiendo(null)} /></li>
              : (
                <li key={marca.fecha}>
                  <span>{diaSemana(marca.fecha)} {Number(marca.fecha.slice(8))}</span>
                  <span className="tenue">{nombrarActividades(marca.actividades ?? ['gym'])}</span>
                  {!soloVer && puedeCambiarActividades(marca, hoy) && (
                    <button type="button" aria-label={`Corregir ${fechaLarga(marca.fecha)}`} onClick={() => setCorrigiendo(marca.fecha)}>Corregir</button>
                  )}
                </li>
              ))}
          </ul>
        </>
      )}
    </section>
  )
}

function Corregir({ marca, alCerrar }: { marca: Marca; alCerrar: () => void }) {
  const { cambiarActividades } = usarGuerrero()
  const [elegidas, setElegidas] = useState<Actividad[]>(marca.actividades ?? ['gym'])
  const alternar = (a: Actividad) => setElegidas(elegidas.includes(a) ? elegidas.filter((otra) => otra !== a) : [...elegidas, a])
  const guardar = async () => {
    if (await cambiarActividades(marca.fecha, elegidas)) alCerrar()
  }
  return (
    <div className="corregir" role="group" aria-label={`Actividad del ${fechaLarga(marca.fecha)}`}>
      <p>¿Qué hiciste el {fechaLarga(marca.fecha)}?</p>
      {ACTIVIDADES.map((a) => (
        <label key={a}>
          <input type="checkbox" checked={elegidas.includes(a)} onChange={() => alternar(a)} />
          {NOMBRE_ACTIVIDAD[a]}
        </label>
      ))}
      <button type="button" className="secundario" onClick={alCerrar}>Cancelar</button>
      <button type="button" className="principal" disabled={!elegidas.length} onClick={() => void guardar()}>Guardar</button>
    </div>
  )
}
