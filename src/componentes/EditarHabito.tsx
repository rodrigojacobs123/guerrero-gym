import { useState, type FormEvent } from 'react'
import { conUnidad, fechaLarga } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { cambiarMeta, crearHabito, leerCantidad, proximoLunes, quitarHabito, renombrar, revisarHabito } from '../datos/habitos'
import type { Guardado } from '../datos/tipos'
import { sumarDias } from '../reglas/fechas'
import { vigenciaEn } from '../reglas/habitos'
import type { Clase } from '../reglas/tipos'

const CLASES: Record<Clase, string> = { hecho: 'Hecho o no hecho', cantidad: 'Con cantidad', evitar: 'Algo que evitar' }
const idNuevo = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Crea, cambia, quita o vuelve a empezar un hábito. Sin id es uno nuevo. */
export function EditarHabito({ id, alCerrar }: { id: string | null; alCerrar: () => void }) {
  const { guardado, hoy, aplicar } = usarGuerrero()
  const habito = id === null ? null : guardado.habitos[id]
  const siguiente = proximoLunes(hoy)
  const actual = habito && vigenciaEn(habito, hoy)
  const despues = habito && vigenciaEn(habito, siguiente)
  const termina = Boolean(actual && !despues)
  const quitado = Boolean(habito && !actual && !despues)
  const previa = despues ?? actual ?? habito?.vigencias.filter((v) => v.dias > 0).at(-1)

  const [nombre, setNombre] = useState(habito?.nombre ?? '')
  const [clase, setClase] = useState<Clase>(habito?.clase ?? 'hecho')
  const [dias, setDias] = useState(previa?.dias ?? 5)
  const [cantidad, setCantidad] = useState(previa?.cantidad ? conUnidad(previa.cantidad).replaceAll(',', '') : '')
  const [unidad, setUnidad] = useState(previa?.unidad ?? '')
  const [error, setError] = useState('')
  const [quitando, setQuitando] = useState(false)

  const cerrarSi = async (cambio: (g: Guardado) => Guardado) => {
    if (await aplicar(cambio)) alCerrar()
  }
  const guardar = (e: FormEvent) => {
    e.preventDefault()
    const meta = { dias, ...(clase === 'cantidad' && { cantidad: leerCantidad(cantidad) ?? undefined, unidad }) }
    const problema = revisarHabito(guardado, { nombre, clase, ...meta }, hoy, id ?? undefined)
    if (problema) return setError(problema)
    if (id === null) {
      const nuevo = idNuevo()
      return void cerrarSi((g) => crearHabito(g, nuevo, { nombre, clase, ...meta }, new Date()))
    }
    void cerrarSi((g) => {
      const ahora = new Date()
      const renombrado = renombrar(g, id, nombre, ahora)
      return termina ? renombrado : cambiarMeta(renombrado, id, meta, ahora)
    })
  }

  return (
    <section className="pantalla habitos">
      <h1>{id === null ? 'Nuevo hábito' : quitado ? 'Volver a empezar' : 'Editar hábito'}</h1>
      <form className="editar" onSubmit={guardar} noValidate>
        <label>
          Nombre
          <input type="text" autoComplete="off" maxLength={40} value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>

        {id === null && (
          <fieldset className="clases">
            <legend>Cómo se cumple</legend>
            {(Object.entries(CLASES) as [Clase, string][]).map(([clave, texto]) => (
              <label key={clave}>
                <input type="radio" name="clase" checked={clase === clave} onChange={() => setClase(clave)} />
                <span>{texto}</span>
              </label>
            ))}
          </fieldset>
        )}

        {!termina && (
          <>
            {clase === 'cantidad' && (
              <div className="cantidad">
                <label>
                  Cantidad al día
                  <input type="text" inputMode="decimal" autoComplete="off" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
                </label>
                <label>
                  Unidad
                  <input type="text" autoComplete="off" autoCapitalize="none" maxLength={12} placeholder="L, min" value={unidad} onChange={(e) => setUnidad(e.target.value)} />
                </label>
              </div>
            )}
            <fieldset className="dias">
              <legend>Días por semana</legend>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <label key={n}>
                  <input type="radio" name="dias" checked={dias === n} onChange={() => setDias(n)} />
                  <span>{n}</span>
                </label>
              ))}
            </fieldset>
          </>
        )}

        <p className="nota">
          {termina ? `Termina el ${fechaLarga(sumarDias(siguiente, -1))}.`
            : actual ? `La meta nueva vale desde el ${fechaLarga(siguiente)}.`
              : `Empieza el ${fechaLarga(siguiente)}. Si falla uno, la semana no se cumple.`}
        </p>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="principal">{id === null ? 'Agregar' : quitado ? 'Volver a empezar' : 'Guardar'}</button>
        <button type="button" className="secundario" onClick={alCerrar}>Cancelar</button>
      </form>

      {id !== null && termina && (
        <button type="button" className="secundario" onClick={() => void cerrarSi((g) => cambiarMeta(g, id, actual!, new Date()))}>Conservar</button>
      )}
      {id !== null && !termina && !quitado && (quitando ? (
        <div className="confirmar">
          <p>{actual ? 'Sigue contando hasta el domingo. Lo que ya anotaste se conserva.' : 'Aún no empieza: se descarta sin afectar nada.'}</p>
          <button type="button" className="secundario" onClick={() => setQuitando(false)}>No quitar</button>
          <button type="button" className="principal" onClick={() => void cerrarSi((g) => quitarHabito(g, id, new Date()))}>Quitar</button>
        </div>
      ) : (
        <button type="button" className="secundario" onClick={() => setQuitando(true)}>Quitar hábito</button>
      ))}
    </section>
  )
}
