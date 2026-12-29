import { useMemo, useState } from 'react'
import { conUnidad, describirMeta, diaSemana, fechaLarga } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { AnotarCantidad } from '../componentes/AnotarCantidad'
import { EditarHabito } from '../componentes/EditarHabito'
import { Icono } from '../componentes/Iconos'
import { Semana } from '../componentes/Semana'
import { aDatos } from '../datos/acciones'
import { anotar, minimoDe, proximoLunes } from '../datos/habitos'
import { REGLAS } from '../reglas/config'
import { fechaMexico, lunesDe, sumarDias } from '../reglas/fechas'
import { cuentaEl, habitosEnSemana, vigenciaEn } from '../reglas/habitos'
import type { Fecha, Habito } from '../reglas/tipos'
import './Habitos.css'

const NUEVO = ''

export function Habitos() {
  const { guardado, hoy } = usarGuerrero()
  const [editando, setEditando] = useState<string | null>(null)
  // Guarda el día en que se abrió: a medianoche, ayer deja de ser ese día.
  const [ayerDesde, setAyerDesde] = useState<Fecha | null>(null)
  const { marcas, habitos = [] } = useMemo(() => aDatos(guardado), [guardado])

  if (editando === NUEVO || (editando !== null && Object.hasOwn(guardado.habitos, editando)))
    return <EditarHabito key={editando} id={editando || null} alCerrar={() => setEditando(null)} />

  const ayer = sumarDias(hoy, -1)
  const esAyer = ayerDesde === hoy
  const fecha = esAyer ? ayer : hoy
  const lunes = lunesDe(fecha)
  const siguiente = proximoLunes(hoy)
  const marcados = new Set(marcas.map((m) => m.fecha))
  const vigentes = habitos.filter((h) => vigenciaEn(h, fecha))
  const otros = esAyer ? [] : habitos.filter((h) => !vigenciaEn(h, hoy))
  const porEmpezar = otros.filter((h) => vigenciaEn(h, siguiente))
  const quitados = otros.filter((h) => !vigenciaEn(h, siguiente))

  const deEjercicio = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).filter((f) => marcados.has(f)).length
  const cuentas = [{ dias: deEjercicio, meta: REGLAS.metaDias }, ...habitosEnSemana(habitos, lunes, hoy)]

  return (
    <section className="pantalla habitos">
      <h1>Hábitos</h1>
      {esAyer
        ? <h2>Ayer, {fechaLarga(ayer)}</h2>
        : habitos.length > 0 && <p className="tenue">Esta semana: {cuentas.filter((c) => c.dias >= c.meta).length} de {cuentas.length}</p>}

      <section className="habito" aria-label="Ejercicio">
        <p className="nombre">Ejercicio</p>
        <Semana lunes={lunes} hoy={hoy} marcados={marcados} />
      </section>
      {vigentes.map((h) => (
        <Tarjeta key={h.id} habito={h} fecha={fecha} esAyer={esAyer} alEditar={() => setEditando(h.id)} />
      ))}
      {habitos.length === 0 && <p>Agrega lo que quieres mantener. Para cumplir la semana tienes que lograrlos todos.</p>}

      <div className="acciones">
        {esAyer
          ? <button type="button" className="secundario" onClick={() => setAyerDesde(null)}>Volver a hoy</button>
          : habitos.some((h) => vigenciaEn(h, ayer)) && (
            <button type="button" className="secundario" onClick={() => setAyerDesde(hoy)}>Marcar ayer, {diaSemana(ayer)}</button>
          )}
        {!esAyer && <button type="button" className="principal" onClick={() => setEditando(NUEVO)}>Agregar hábito</button>}
      </div>

      {porEmpezar.length > 0 && (
        <>
          <h2>{porEmpezar.length === 1 ? 'Empieza' : 'Empiezan'} el {fechaLarga(siguiente)}</h2>
          <ul>
            {porEmpezar.map((h) => (
              <li key={h.id}>
                <Nombre nombre={h.nombre} alEditar={() => setEditando(h.id)} />
                <p className="tenue">{describirMeta(vigenciaEn(h, siguiente)!)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
      {quitados.length > 0 && (
        <>
          <h2>Quitados</h2>
          <ul>
            {quitados.map((h) => (
              <li key={h.id} className="quitado">
                <p className="nombre">{h.nombre}</p>
                <button type="button" className="secundario" aria-label={`Volver a empezar ${h.nombre}`} onClick={() => setEditando(h.id)}>
                  Volver a empezar
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

const Nombre = ({ nombre, alEditar }: { nombre: string; alEditar: () => void }) => (
  <button type="button" className="nombre" aria-label={`Editar ${nombre}`} onClick={alEditar}>
    <span>{nombre}</span>
    <Icono nombre="siguiente" />
  </button>
)

function Tarjeta({ habito, fecha, esAyer, alEditar }: { habito: Habito; fecha: Fecha; esAyer: boolean; alEditar: () => void }) {
  const { guardado, hoy, aplicar } = usarGuerrero()
  const [anotando, setAnotando] = useState(false)
  const { id, nombre, clase, totales } = habito
  const vigencia = vigenciaEn(habito, fecha)!
  const lunes = lunesDe(fecha)
  const marcados = new Set(Object.keys(totales).filter((f) => cuentaEl(habito, f)))
  const total = totales[fecha] ?? 0
  const minimo = minimoDe(guardado.registros[`${id}/${fecha}`], hoy)
  const logrado = marcados.has(fecha)
  const verbo = clase === 'evitar' ? 'Lo logré' : 'Hecho'

  /** Lo de hoy va al día en que se toca, aunque la pantalla siga abierta desde ayer. */
  const guardar = (calcular: (previo: number) => number) => aplicar((g) => {
    const ahora = new Date()
    const dia = esAyer ? fecha : fechaMexico(ahora)
    return anotar(g, id, dia, calcular(g.registros[`${id}/${dia}`]?.total ?? 0), ahora)
  })

  const siguiente = proximoLunes(hoy)
  const despues = vigenciaEn(habito, siguiente)
  const cambia = !esAyer && habito.vigencias.some((v) => v.desde === siguiente)

  return (
    <section className="habito" aria-label={nombre}>
      <Nombre nombre={nombre} alEditar={alEditar} />
      {vigencia.cantidad !== undefined && (
        <p className="tenue">{esAyer ? 'Ayer' : 'Hoy'}: {conUnidad(total)} de {conUnidad(vigencia.cantidad, vigencia.unidad)}</p>
      )}
      <div className="avance">
        <Semana lunes={lunes} hoy={hoy} marcados={marcados} meta={vigencia.dias} />
        {clase === 'cantidad' ? (
          <button type="button" className="marcar" aria-label={`Anotar, ${nombre}`} aria-expanded={anotando} data-logrado={logrado || undefined}
            onClick={() => setAnotando(!anotando)}>
            Anotar
          </button>
        ) : (
          <button type="button" className="marcar" aria-label={`${verbo}, ${nombre}`} aria-pressed={logrado} data-logrado={logrado || undefined}
            disabled={logrado && minimo > 0} onClick={() => void guardar(() => (logrado ? 0 : 1))}>
            {logrado && <Icono nombre="hecho" />}
            {verbo}
          </button>
        )}
      </div>
      {anotando && (
        <AnotarCantidad unidad={vigencia.unidad} minimo={minimo} alGuardar={guardar} alCerrar={() => setAnotando(false)} />
      )}
      {cambia && (
        <p className="nota">
          {despues ? `Desde el ${fechaLarga(siguiente)}: ${describirMeta(despues)}` : `Termina el ${fechaLarga(sumarDias(siguiente, -1))}`}
        </p>
      )}
    </section>
  )
}
