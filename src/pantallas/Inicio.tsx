import { useMemo, useState } from 'react'
import { calcularAvisos } from '../app/avisos'
import { diaSemana, FORMAS, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { Escenario } from '../componentes/Escenario'
import { Icono } from '../componentes/Iconos'
import { Semana } from '../componentes/Semana'
import { aDatos } from '../datos/acciones'
import { puedeDeshacer, puedeMarcar } from '../reglas/asistencia'
import { lunesDe, sumarDias } from '../reglas/fechas'
import type { Zona } from '../reglas/tipos'
import './Inicio.css'

type Props = { activa: boolean; irA: (pantalla: 'subir' | 'ajustes') => void }

// En desarrollo el arte sale de la carpeta privada de la Mac.
const deLaMac = import.meta.env.DEV ? (archivo: string) => `/arte-privado/forma1/${archivo}` : null

export function Inicio({ activa, irA }: Props) {
  const { estado, guardado, hoy, marcar, marcarHoy, deshacer, sincro } = usarGuerrero()
  const [destello, setDestello] = useState(0)
  const marcas = useMemo(() => aDatos(guardado).marcas, [guardado])
  const marcados = useMemo(() => new Set(marcas.map((m) => m.fecha)), [marcas])
  const avisos = useMemo(() => calcularAvisos(estado, guardado), [estado, guardado])
  const niveles = useMemo(
    () => Object.fromEntries(Object.entries(estado.zonas).map(([z, { nivelVisible }]) => [z, nivelVisible])) as Record<Zona, number>,
    [estado],
  )
  const ayer = sumarDias(hoy, -1)
  const { forma, puntos, siguienteUmbral, racha } = estado
  const conProblema = sincro.fase === 'token' || sincro.fase === 'permiso'

  const cargar = async (accion: Promise<void>) => {
    await accion
    setDestello((n) => n + 1)
  }

  return (
    <section className="inicio" inert={!activa}>
      <header>
        <h1>{FORMAS[forma - 1]}</h1>
        <p>Forma {forma} de {FORMAS.length}</p>
        <button type="button" onClick={() => irA('ajustes')} aria-label={conProblema ? 'Ajustes, hay un problema con el token' : 'Ajustes'}
          data-problema={conProblema || undefined}>
          <Icono nombre="ajustes" />
        </button>
      </header>

      <Escenario fuente={deLaMac} niveles={niveles} aura={estado.aura} activo={activa} destello={destello} />

      <div className="mando">
        {avisos.map(({ texto, ir }) => ir
          ? <button key={texto} type="button" className="aviso" onClick={() => irA(ir)}>{texto}</button>
          : <p key={texto} className="aviso">{texto}</p>)}

        <Semana lunes={lunesDe(hoy)} hoy={hoy} marcados={marcados} />

        <div className="cifras">
          <p>{plural(racha, 'semana', 'semanas')} de racha</p>
          <p>{siguienteUmbral === null ? plural(puntos, 'punto', 'puntos') : `${puntos} de ${siguienteUmbral} puntos para ${FORMAS[forma]}`}</p>
        </div>

        {marcados.has(hoy) ? (
          <div className="hecho">
            <p role="status">Hecho</p>
            <button type="button" onClick={() => deshacer(hoy)}>Deshacer</button>
          </div>
        ) : (
          <button type="button" className="hoy" onClick={() => cargar(marcarHoy())} disabled={!puedeMarcar(hoy, hoy, marcas)}>
            Hoy fui al gym
          </button>
        )}

        <div className="ayer">
          {puedeMarcar(ayer, hoy, marcas) && (
            <button type="button" onClick={() => cargar(marcar(ayer))}>Marcar ayer, {diaSemana(ayer)}</button>
          )}
          {puedeDeshacer(ayer, hoy, marcas) && (
            <button type="button" onClick={() => deshacer(ayer)}>Quitar ayer, {diaSemana(ayer)}</button>
          )}
        </div>
      </div>
    </section>
  )
}
