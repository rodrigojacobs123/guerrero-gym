import { useMemo, useState } from 'react'
import { diaCorto, enLista, fechaLarga, FORMAS, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { compararRespaldo, crearRespaldo, leerRespaldo, restaurar, type Comparacion } from '../datos/respaldo'
import type { Guardado, Instante } from '../datos/tipos'
import { fechaMexico } from '../reglas/fechas'
import type { Fecha } from '../reglas/tipos'

const CUANTOS = 12
/** 4 ene, 5 ene y 6 ene */
const nombrar = (fechas: Fecha[]) => {
  const ultimas = fechas.slice(-CUANTOS).map(diaCorto)
  const resto = fechas.length - ultimas.length
  return enLista.format(resto > 0 ? [...ultimas, `${resto} más`] : ultimas)
}

/** Lo que cambiaría, de lo más grave a lo menos. */
function describir({ marcas, habitos, entrenamientos, zonas, forma }: Comparacion): string[] {
  const dias = (n: number) => plural(n, 'día marcado', 'días marcados')
  const sesiones = (n: number) => plural(n, 'entrenamiento', 'entrenamientos')
  const logrados = (n: number) => `${plural(n, 'día logrado', 'días logrados')} de tus hábitos.`
  const de = (fechas: Fecha[], frase: (n: number) => string) => fechas.length ? [`${frase(fechas.length)}: ${nombrar(fechas)}.`] : []
  const vuelve = (n: number) => (n === 1 ? 'Volvería' : 'Volverían')
  const cambia = (n: number) => (n === 1 ? 'Cambiaría' : 'Cambiarían')
  return [
    ...de(marcas.pierde, (n) => `Perderías ${dias(n)}`),
    ...(habitos.pierde ? [`Perderías ${logrados(habitos.pierde)}`] : []),
    ...de(entrenamientos.pierde, (n) => `Perderías ${sesiones(n)}`),
    ...(forma.antes === forma.ahora ? [] : [`Tu guerrero pasaría de ${FORMAS[forma.antes - 1]} a ${FORMAS[forma.ahora - 1]}.`]),
    ...de(marcas.agrega, (n) => `${vuelve(n)} ${dias(n)}`),
    ...(habitos.agrega ? [`${vuelve(habitos.agrega)} ${logrados(habitos.agrega)}`] : []),
    ...de(entrenamientos.agrega, (n) => `${vuelve(n)} ${sesiones(n)}`),
    ...de(entrenamientos.cambia, (n) => `${cambia(n)} ${sesiones(n)}`),
    ...de(marcas.cambia, (n) => `Cambiaría la actividad de ${plural(n, 'día', 'días')}`),
    ...(habitos.cambian ? [`${cambia(habitos.cambian)} ${plural(habitos.cambian, 'hábito', 'hábitos')}.`] : []),
    ...(zonas ? [`${plural(zonas, 'ejercicio cambiaría', 'ejercicios cambiarían')} de zona.`] : []),
  ]
}

/** El menú Compartir del iPhone deja guardarlo en Archivos. Donde no existe, se descarga. */
async function entregar(g: Guardado) {
  const { nombre, texto } = crearRespaldo(g, new Date())
  const archivo = new File([texto], nombre, { type: 'application/json' })
  if (navigator.canShare?.({ files: [archivo] })) return navigator.share({ files: [archivo] })
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(archivo)
  enlace.download = nombre
  enlace.click()
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000)
}

export function Respaldo() {
  const { guardado, sincro, aplicar } = usarGuerrero()
  const [elegido, setElegido] = useState<{ guardado: Guardado; creado: Instante } | null>(null)
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const cambios = useMemo(() => elegido && describir(compararRespaldo(guardado, elegido.guardado, new Date())), [guardado, elegido])
  const delDia = elegido && fechaLarga(fechaMexico(new Date(elegido.creado)))

  const limpiar = () => {
    setAviso('')
    setError('')
  }
  const respaldar = async () => {
    limpiar()
    try {
      await entregar(guardado)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError('No pude preparar el respaldo. Inténtalo otra vez.')
    }
  }
  const abrir = async (archivo: File | undefined) => {
    if (!archivo) return
    limpiar()
    setElegido(null)
    try {
      setElegido(leerRespaldo(await archivo.text()))
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const confirmar = async () => {
    if (!elegido || !await aplicar((g) => restaurar(g, elegido.guardado, new Date()))) return
    setElegido(null)
    setAviso(`Listo. Tus datos son los del ${delDia}.`)
  }

  return (
    <>
      <h2>Respaldo</h2>
      {aviso && <p role="status">{aviso}</p>}
      {error && <p className="nota" role="alert">{error}</p>}
      {!elegido && (
        <>
          <p className="tenue">Un archivo con tus días, hábitos, entrenamientos y zonas. No incluye tu token.</p>
          <div className="confirmar">
            <button type="button" className="secundario" onClick={() => void respaldar()}>Guardar respaldo</button>
            <label className="secundario elegir-respaldo">
              Restaurar un respaldo
              <input type="file" accept=".json,application/json" onChange={(e) => {
                void abrir(e.target.files?.[0])
                e.target.value = '' // para poder elegir otra vez el mismo
              }} />
            </label>
          </div>
        </>
      )}
      {elegido && cambios && (
        <div className="revisar-respaldo">
          <h3>Respaldo del {delDia}</h3>
          {cambios.length ? <ul>{cambios.map((c) => <li key={c}>{c}</li>)}</ul> : <p>Tiene lo mismo que hay en este teléfono.</p>}
          <p className="nota">
            Reemplaza todo lo de este teléfono. {sincro.fase === 'sin token'
              ? <span>Cuando conectes tu repositorio, se unirá con lo que haya ahí.</span>
              : <span>También reemplaza lo que hay en tu repositorio.</span>}
          </p>
          <button type="button" className="secundario" onClick={() => void respaldar()}>Guardar antes lo de hoy</button>
          <div className="confirmar">
            <button type="button" className="secundario" onClick={() => setElegido(null)}>Cancelar</button>
            <button type="button" className="principal" onClick={() => void confirmar()}>Restaurar</button>
          </div>
        </div>
      )}
    </>
  )
}
