import { useMemo, useState } from 'react'
import { calcularAvisos } from '../app/avisos'
import { diaSemana, FORMAS, plural } from '../app/textos'
import type { ArteDeFormas } from '../app/usarArte'
import { nivelesVisibles, usarGuerrero } from '../app/usarGuerrero'
import { Escenario } from '../componentes/Escenario'
import { Icono } from '../componentes/Iconos'
import { Semana } from '../componentes/Semana'
import { aDatos } from '../datos/acciones'
import type { NumeroDeForma } from '../guerrero/formas'
import { puedeDeshacer, puedeMarcar } from '../reglas/asistencia'
import { lunesDe, sumarDias } from '../reglas/fechas'
import './Inicio.css'

type Props = {
  activa: boolean
  arte: ArteDeFormas
  recordatoriosCaidos?: boolean
  /** Sin él es la simulación: no hay adónde ir ni días que marcar. */
  irA?: (pantalla: 'subir' | 'ajustes') => void
}

export function Inicio({ activa, arte, recordatoriosCaidos, irA }: Props) {
  const app = usarGuerrero()
  const { estado, guardado, hoy, marcar, marcarHoy, deshacer, sincro } = app
  const [destello, setDestello] = useState(0)
  const marcas = useMemo(() => aDatos(guardado).marcas, [guardado])
  const marcados = useMemo(() => new Set(marcas.map((m) => m.fecha)), [marcas])
  const avisos = useMemo(() => calcularAvisos(estado, guardado, recordatoriosCaidos), [estado, guardado, recordatoriosCaidos])
  const niveles = useMemo(() => nivelesVisibles(estado), [estado])
  const ayer = sumarDias(hoy, -1)
  const { forma, puntos, siguienteUmbral, racha } = estado
  const conProblema = ['token', 'permiso', 'github'].includes(sincro.fase)

  const cargar = async (accion: Promise<boolean>) => {
    if (await accion) setDestello((n) => n + 1)
  }

  return (
    <section className="inicio" inert={!activa}>
      <header>
        <h1>{FORMAS[forma - 1]}</h1>
        <p>Forma {forma} de {FORMAS.length}</p>
        {irA && (
          <button type="button" onClick={() => irA('ajustes')} aria-label={conProblema ? 'Ajustes, hay un problema al sincronizar' : 'Ajustes'}
            data-problema={conProblema || undefined}>
            <Icono nombre="ajustes" />
          </button>
        )}
      </header>

      <Escenario fuentes={arte.fuentes} forma={arte.visible as NumeroDeForma} descargando={arte.descargando} niveles={niveles}
        aura={estado.aura} activo={activa} destello={destello} alFallar={arte.descartar} />

      <div className="mando">
        {arte.espera && <p className="aviso">{arte.espera}</p>}
        {avisos.map(({ texto, ir }) => ir && irA
          ? <button key={texto} type="button" className="aviso" onClick={() => irA(ir)}>{texto}</button>
          : <p key={texto} className="aviso">{texto}</p>)}

        <Semana lunes={lunesDe(hoy)} hoy={hoy} marcados={marcados} />

        <div className="cifras">
          <p>{plural(racha, 'semana', 'semanas')} de racha</p>
          <p>{siguienteUmbral === null ? plural(puntos, 'punto', 'puntos') : `${puntos} de ${siguienteUmbral} puntos para ${FORMAS[forma]}`}</p>
        </div>

        {irA && (marcados.has(hoy) ? (
          <div className="hecho">
            <p role="status">Hecho</p>
            <button type="button" onClick={() => deshacer(hoy)}>Deshacer</button>
          </div>
        ) : (
          <button type="button" className="hoy" onClick={() => cargar(marcarHoy())} disabled={!puedeMarcar(hoy, hoy, marcas)}>
            Hoy fui al gym
          </button>
        ))}

        {irA && <div className="ayer">
          {puedeMarcar(ayer, hoy, marcas) && (
            <button type="button" onClick={() => cargar(marcar(ayer))}>Marcar ayer, {diaSemana(ayer)}</button>
          )}
          {puedeDeshacer(ayer, hoy, marcas) && (
            <button type="button" onClick={() => deshacer(ayer)}>Quitar ayer, {diaSemana(ayer)}</button>
          )}
        </div>}
      </div>
    </section>
  )
}
