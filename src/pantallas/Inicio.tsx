import { useMemo, useState } from 'react'
import { calcularAvisos } from '../app/avisos'
import { FORMAS, plural } from '../app/textos'
import type { ArteDeFormas } from '../app/usarArte'
import { nivelesVisibles, usarGuerrero } from '../app/usarGuerrero'
import { Escenario } from '../componentes/Escenario'
import { Icono } from '../componentes/Iconos'
import { MarcarEjercicio } from '../componentes/MarcarEjercicio'
import { Semana } from '../componentes/Semana'
import { aDatos } from '../datos/acciones'
import type { NumeroDeForma } from '../guerrero/formas'
import { lunesDe } from '../reglas/fechas'
import { habitosDeHoy, vigenciaEn } from '../reglas/habitos'
import './Inicio.css'

type Props = {
  activa: boolean
  arte: ArteDeFormas
  recordatoriosCaidos?: boolean
  /** Sin él es la simulación: no hay adónde ir ni días que marcar. */
  irA?: (pantalla: 'habitos' | 'subir' | 'ajustes') => void
}

export function Inicio({ activa, arte, recordatoriosCaidos, irA }: Props) {
  const app = usarGuerrero()
  const { estado, guardado, hoy, sincro } = app
  const [destello, setDestello] = useState(0)
  const { marcas, habitos = [] } = useMemo(() => aDatos(guardado), [guardado])
  const deHoy = habitos.some((h) => vigenciaEn(h, hoy)) ? habitosDeHoy(habitos, hoy) : null
  const marcados = useMemo(() => new Set(marcas.map((m) => m.fecha)), [marcas])
  const avisos = useMemo(() => calcularAvisos(estado, guardado, recordatoriosCaidos), [estado, guardado, recordatoriosCaidos])
  const niveles = useMemo(() => nivelesVisibles(estado), [estado])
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

        {irA && (
          <MarcarEjercicio marcas={marcas} alMarcar={cargar}>
            {deHoy && (
              <button type="button" onClick={() => irA('habitos')}>
                Hábitos de hoy: {deHoy.tocan.length ? `${deHoy.hechos.length} de ${deHoy.tocan.length}` : 'listos'}
              </button>
            )}
          </MarcarEjercicio>
        )}
      </div>
    </section>
  )
}
