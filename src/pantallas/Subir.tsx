import { useMemo, useState } from 'react'
import { describirRecord, diaYMes, fechaLarga, FORMAS, NOMBRE_ZONA, plural } from '../app/textos'
import { usarGuerrero } from '../app/usarGuerrero'
import { DiasPrevios } from '../componentes/DiasPrevios'
import { ElegirZona } from '../componentes/ElegirZona'
import { aplicarCarga, prepararCarga } from '../datos/carga'
import { puedeCorregirPrevios } from '../datos/acciones'
import type { Decision } from '../excel/fusionar'
import type { Carga } from '../excel/leer'
import { REGLAS } from '../reglas/config'
import { compararEstados, type Cambios, type Estado } from '../reglas/estado'
import { sugerirZona } from '../reglas/sugerirZona'
import type { Fecha, Zona } from '../reglas/tipos'
import './Subir.css'

type Paso =
  | { en: 'elegir' }
  | { en: 'leyendo' }
  | { en: 'revisar'; cargas: Carga[]; errores: { nombre: string; mensaje: string }[] }
  | { en: 'resumen'; antes: Estado }

export function Subir({ irAAjustes }: { irAAjustes: () => void }) {
  const { guardado, estado, hoy, sincro } = usarGuerrero()
  const [paso, setPaso] = useState<Paso>({ en: 'elegir' })
  const [confirmados, setConfirmados] = useState(false)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const ultimo = guardado.historial.exports.at(-1)?.exportado.slice(0, 10)
  // Un Excel anterior al inicio no trae días que proponer: preguntar entonces gastaría la única confirmación.
  const faltanPrevios = ultimo !== undefined && ultimo >= REGLAS.inicio && hoy >= REGLAS.inicio && !guardado.cargaInicial
  const corregibles = puedeCorregirPrevios(guardado, hoy)
  const sinConectar = sincro.fase === 'sin token' && !Object.keys(guardado.zonas).length
  const conPrevios = faltanPrevios || (corrigiendo && corregibles)

  const leer = async (archivos: File[]) => {
    if (!archivos.length) return
    setPaso({ en: 'leyendo' })
    const cargas: Carga[] = []
    const errores: { nombre: string; mensaje: string }[] = []
    try {
      const { ErrorDeExcel, leerExcel } = await import('../excel/leer')
      for (const archivo of archivos) {
        try {
          cargas.push(await leerExcel(archivo, archivo.name))
        } catch (e) {
          errores.push({ nombre: archivo.name, mensaje: e instanceof ErrorDeExcel ? e.message : 'No pude leer este archivo. Exporta de nuevo desde MacroFactor.' })
        }
      }
    } catch {
      errores.push({ nombre: 'Lector de Excel', mensaje: 'No pude abrirlo. Cierra la app y vuelve a intentarlo.' })
    }
    setPaso({ en: 'revisar', cargas, errores })
  }

  if (paso.en === 'revisar') return <Revisar {...paso} alConectar={sinConectar ? irAAjustes : undefined} alCancelar={() => setPaso({ en: 'elegir' })} alGuardar={(antes) => setPaso({ en: 'resumen', antes })} />

  return (
    <section className="pantalla subir">
      {paso.en === 'resumen' ? <Resumen cambios={compararEstados(paso.antes, estado)} /> : <h1>Subir Excel</h1>}
      {confirmados && !conPrevios && <p role="status">Días confirmados. Ya cuentan en tu calendario.</p>}
      {conPrevios && <DiasPrevios alConfirmar={() => { setConfirmados(true); setCorrigiendo(false) }} />}
      {corregibles && !conPrevios && (
        <button type="button" className="secundario" onClick={() => setCorrigiendo(true)}>Corregir días previos</button>
      )}

      {paso.en === 'resumen' ? (
        <button type="button" className="secundario" onClick={() => setPaso({ en: 'elegir' })}>Subir otro</button>
      ) : (
        <>
          {!conPrevios && (
            <ol className="pasos">
              <li>En MacroFactor, exporta tus entrenamientos y guarda el archivo en Archivos.</li>
              <li>Elígelo aquí. Puedes elegir varios a la vez.</li>
            </ol>
          )}
          {sinConectar && (
            <>
              <p className="nota">Conecta primero tu repositorio: ahí están las zonas de tus ejercicios.</p>
              <button type="button" className="secundario conectar" onClick={irAAjustes}>Conectar repositorio</button>
            </>
          )}
          <label className="principal elegir" data-ocupado={paso.en === 'leyendo' || undefined}>
            {paso.en === 'leyendo' ? 'Leyendo…' : 'Elegir archivos'}
            <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple
              disabled={paso.en === 'leyendo'} onChange={(e) => void leer([...e.target.files ?? []])} />
          </label>
          {ultimo && <p className="tenue">Tu último Excel es del {diaYMes(ultimo)}.</p>}
        </>
      )}
    </section>
  )
}

type PropsRevisar = {
  cargas: Carga[]
  errores: { nombre: string; mensaje: string }[]
  /** Solo si este teléfono aún no tiene tu tabla de zonas. */
  alConectar?: () => void
  alCancelar: () => void
  alGuardar: (antes: Estado) => void
}

function Revisar({ cargas, errores, alConectar, alCancelar, alGuardar }: PropsRevisar) {
  const { guardado, estado, aplicar } = usarGuerrero()
  const [corregidas, setCorregidas] = useState<Record<string, Zona | null>>({})
  const [decisiones, setDecisiones] = useState<Record<Fecha, Decision['accion']>>({})
  const [guardando, setGuardando] = useState(false)
  const [aMano, setAMano] = useState(!alConectar)
  const { nuevos, cambiados, ausentes, sinZona } = useMemo(() => prepararCarga(guardado, cargas), [guardado, cargas])
  const nada = !nuevos.length && !cambiados.length && !ausentes.length && !sinZona.length
  const zonas = Object.fromEntries(sinZona.flatMap((e) => {
    const zona = Object.hasOwn(corregidas, e) ? corregidas[e] : sugerirZona(e)
    return zona === undefined ? [] : [[e, zona]]
  }))
  const esSugerida = (e: string) => !Object.hasOwn(corregidas, e) && Object.hasOwn(zonas, e)
  const faltan = sinZona.filter((e) => !Object.hasOwn(zonas, e)).length + ausentes.filter((f) => !decisiones[f]).length

  const guardar = async () => {
    setGuardando(true)
    const ahora = new Date()
    const antes = estado // el resumen compara contra lo que había
    if (await aplicar((g) => aplicarCarga(g, cargas, zonas, decisiones, ahora))) alGuardar(antes)
    else setGuardando(false)
  }

  return (
    <section className="pantalla subir">
      <h1>Revisa antes de guardar</h1>
      {errores.length > 0 && (
        <ul className="errores" role="alert">
          {errores.map(({ nombre, mensaje }) => <li key={nombre}><strong>{nombre}</strong><br />{mensaje}</li>)}
        </ul>
      )}

      {cargas.length > 0 && nada && <p>Ya tenías todo lo que trae {cargas.length === 1 ? 'este archivo' : 'estos archivos'}.</p>}
      {nuevos.length > 0 && <><h2>{plural(nuevos.length, 'día nuevo', 'días nuevos')}</h2><Fechas de={nuevos} /></>}
      {cambiados.length > 0 && <><h2>{plural(cambiados.length, 'día corregido', 'días corregidos')}</h2><Fechas de={cambiados} /></>}

      {ausentes.length > 0 && (
        <>
          <h2>{ausentes.length === 1 ? 'Un día ya no aparece' : `${ausentes.length} días ya no aparecen`}</h2>
          {ausentes.map((fecha) => (
            <fieldset key={fecha}>
              <legend>El {fechaLarga(fecha)} ya no está en MacroFactor. ¿Lo borro o lo conservo?</legend>
              {(['conservar', 'borrar'] as const).map((accion) => (
                <label key={accion}>
                  <input type="radio" name={fecha} checked={decisiones[fecha] === accion} onChange={() => setDecisiones((d) => ({ ...d, [fecha]: accion }))} />
                  {accion === 'borrar' ? 'Borrar' : 'Conservar'}
                </label>
              ))}
            </fieldset>
          ))}
        </>
      )}

      {sinZona.length > 0 && !aMano && (
        <>
          <h2>Falta tu tabla de zonas</h2>
          <p>Este teléfono no sabe qué trabaja cada ejercicio. Conecta tu repositorio para traer tu tabla y después vuelve a elegir el archivo.</p>
          <button type="button" className="principal" onClick={alConectar}>Conectar repositorio</button>
          <button type="button" className="secundario" onClick={() => setAMano(true)}>Elegir {plural(sinZona.length, 'zona', 'zonas')} a mano</button>
        </>
      )}

      {sinZona.length > 0 && aMano && (
        <>
          <h2>¿Qué trabajan estos ejercicios?</h2>
          <p className="tenue">No están en tu tabla. {sinZona.some(esSugerida) && 'Revisa los sugeridos antes de guardar. '}Puedes corregirlo después en Ajustes.</p>
          {sinZona.map((e) => <ElegirZona key={e} ejercicio={e} valor={zonas[e]} sugerida={esSugerida(e)} alElegir={(z) => setCorregidas((previas) => ({ ...previas, [e]: z }))} />)}
        </>
      )}

      <div className="acciones">
        {cargas.length > 0 && !nada && (aMano || !sinZona.length) && (
          <>
            {faltan > 0 && <p className="tenue">Te falta responder {faltan}.</p>}
            <button type="button" className="principal" disabled={faltan > 0 || guardando} onClick={() => void guardar()}>Guardar cambios</button>
          </>
        )}
        <button type="button" className="secundario" disabled={guardando} onClick={alCancelar}>{cargas.length > 0 && !nada ? 'Cancelar' : 'Elegir otro archivo'}</button>
      </div>
    </section>
  )
}

const Fechas = ({ de }: { de: Fecha[] }) => (
  <p className="tenue">{de.length <= 3 ? de.map(diaYMes).join(', ') : `Del ${diaYMes(de[0])} al ${diaYMes(de.at(-1)!)}`}</p>
)

function Resumen({ cambios: { records, zonas, forma } }: { cambios: Cambios }) {
  const ejercicios = [...new Set(records.map((r) => r.ejercicio))]
  return (
    <div role="status">
      <h1>Guardado</h1>
      {forma && <p className="logro">Alcanzaste la forma {forma.ahora}: {FORMAS[forma.ahora - 1]}</p>}
      {zonas.map(({ zona, antes, ahora }) => (
        <p key={zona} className="logro">{NOMBRE_ZONA[zona]} {ahora > antes ? 'sube' : 'baja'} de nivel {antes} a {ahora}</p>
      ))}
      {zonas.length === 0 && <p className="tenue">Tu guerrero sigue igual: ninguna zona cambió de nivel.</p>}
      <h2>{records.length ? plural(records.length, 'récord nuevo', 'récords nuevos') : 'Sin récords nuevos'}</h2>
      {ejercicios.map((ejercicio) => (
        <div key={ejercicio} className="record">
          <h3>{ejercicio}</h3>
          <ul>
            {records.filter((r) => r.ejercicio === ejercicio).map((r) => (
              <li key={r.fecha + r.tipo}>{describirRecord(r)} <span className="tenue">{diaYMes(r.fecha)}</span></li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
