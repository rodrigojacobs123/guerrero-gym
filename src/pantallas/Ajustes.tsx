import { useEffect, useId, useState, type FormEvent } from 'react'
import { evolucionesListas } from '../app/cinematica'
import { FORMAS } from '../app/textos'
import type { ArteDeFormas } from '../app/usarArte'
import type { Recordatorios as Avisos } from '../app/usarAvisos'
import { usarGuerrero } from '../app/usarGuerrero'
import { ElegirZona } from '../componentes/ElegirZona'
import { Galeria } from '../componentes/Galeria'
import { Recordatorios } from '../componentes/Recordatorios'
import { Respaldo } from '../componentes/Respaldo'
import { asignarZona } from '../datos/acciones'
import { ErrorDeGitHub, REPO_DE_DATOS } from '../datos/github'
import './Ajustes.css'

// GitHub llena el formulario con estos datos; el repositorio lo elige la persona.
const CREAR_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'guerrero-gym', expires_in: '366', contents: 'write' })}`

type Props = { arte: ArteDeFormas; alVerEvolucion: (forma: number) => void; avisos: Avisos; alInstalar: () => void; alSimular: () => void }

export function Ajustes({ arte, alVerEvolucion, avisos, alInstalar, alSimular }: Props) {
  const { guardado, estado, aplicar } = usarGuerrero()
  const ejercicios = [...new Set([...Object.keys(guardado.zonas), ...estado.ejerciciosSinZona])].sort((a, b) => a.localeCompare(b))
  return (
    <section className="pantalla ajustes">
      <h1>Ajustes</h1>
      <Repositorio />
      <Recordatorios avisos={avisos} alInstalar={alInstalar} />
      <Respaldo />
      <Galeria alcanzada={estado.forma} listas={evolucionesListas(estado.forma, arte.conArte)} alVer={alVerEvolucion} />
      <h2>Simulación</h2>
      <p className="tenue">Adelanta semanas y mira las {FORMAS.length} formas con datos inventados. Los tuyos no cambian.</p>
      <button type="button" className="secundario" onClick={alSimular}>Abrir simulación</button>
      {ejercicios.length > 0 && (
        <details className="zonas-ejercicios">
          <summary>{ejercicios.length === 1 ? 'Zona de tu ejercicio' : `Zonas de tus ${ejercicios.length} ejercicios`}</summary>
          <p className="tenue">Al cambiar una zona se recalculan sus niveles.</p>
          {ejercicios.map((e) => (
            <ElegirZona key={e} ejercicio={e} valor={guardado.zonas[e]?.zona} alElegir={(zona) => void aplicar((g) => asignarZona(g, e, zona, new Date()))} />
          ))}
        </details>
      )}
    </section>
  )
}

function Repositorio() {
  const { almacen, sincro } = usarGuerrero()
  const id = useId()
  const [final, setFinal] = useState<string | null>()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [quitando, setQuitando] = useState(false)

  // Solo se conservan los últimos 4 caracteres: el token completo nunca llega a la pantalla.
  useEffect(() => {
    let vigente = true
    void almacen.leerToken().then((token) => vigente && setFinal(token ? token.slice(-4) : null))
    return () => void (vigente = false)
  }, [almacen, sincro.fase])

  const conectar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const campo = e.currentTarget.elements.namedItem('token') as HTMLInputElement
    const token = campo.value.trim()
    if (!token) return setError('Pega primero el token que copiaste de GitHub.')
    setOcupado(true)
    setError('')
    try {
      await sincro.conectar(token)
      campo.value = ''
    } catch (causa) {
      const { problema, message } = causa instanceof ErrorDeGitHub ? causa : new ErrorDeGitHub('github')
      setError(problema === 'sin señal' ? 'Sin señal: no pude comprobar el token, así que no lo guardé. Inténtalo con internet.' : message)
    } finally {
      setOcupado(false)
    }
  }

  if (final === undefined) return null
  const conProblema = sincro.fase === 'token' || sincro.fase === 'permiso'
  const situacion = {
    'sin token': 'Tus datos solo están en este teléfono.',
    'al día': 'Todo está guardado en tu repositorio.',
    pendiente: 'Tienes cambios por subir.',
    sincronizando: 'Sincronizando…',
  }[sincro.fase as string] ?? sincro.mensaje

  return (
    <>
      <h2>Tu repositorio</h2>
      <p role="status">{situacion}</p>

      {final !== null && (
        <>
          <p className="tenue">Token guardado. Termina en {final}.</p>
          {quitando ? (
            <div className="confirmar">
              <p>¿Quitar el token? Tus datos se quedan en este teléfono, pero dejarán de guardarse en GitHub.</p>
              <button type="button" className="secundario" onClick={() => setQuitando(false)}>Cancelar</button>
              <button type="button" className="secundario" onClick={() => { setQuitando(false); void sincro.desconectar() }}>Sí, quitarlo</button>
            </div>
          ) : (
            <div className="confirmar">
              <button type="button" className="secundario" disabled={sincro.fase === 'sincronizando'} onClick={() => void sincro.ahora()}>Sincronizar</button>
              <button type="button" className="secundario" onClick={() => setQuitando(true)}>Quitar token</button>
            </div>
          )}
        </>
      )}

      {(final === null || conProblema) && (
        <>
          <ol className="pasos">
            <li>Abre GitHub con el botón de abajo. El nombre, la duración y el permiso ya vienen llenos.</li>
            <li>En Repository access elige Only select repositories y marca {REPO_DE_DATOS}.</li>
            <li>Toca Generate token, cópialo y pégalo aquí.</li>
          </ol>
          <a className="secundario enlace" href={CREAR_TOKEN} target="_blank" rel="noreferrer">Crear token en GitHub</a>
          <form onSubmit={(e) => void conectar(e)}>
            <label htmlFor={id}>Token de GitHub</label>
            {/* Sin estado de React: así el token no queda escrito en el HTML de la página. */}
            <input id={id} name="token" type="password" autoComplete="off" autoCapitalize="off" spellCheck={false} />
            {error && <p className="nota" role="alert">{error}</p>}
            <button type="submit" className="principal" disabled={ocupado}>{ocupado ? 'Comprobando…' : 'Guardar token'}</button>
          </form>
        </>
      )}
    </>
  )
}
