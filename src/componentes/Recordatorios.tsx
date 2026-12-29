import type { Recordatorios as Avisos } from '../app/usarAvisos'
import { REGLAS } from '../reglas/config'

const HORA = `${REGLAS.avisos.hora}:00 a.m.`

const TEXTOS = {
  'sin instalar': 'Para recibirlos, abre la app desde su icono en la pantalla de inicio.',
  'no compatible': 'Este equipo no puede recibirlos. Actívalos en tu iPhone, con iOS 18.4 o posterior.',
  bloqueados: 'Los avisos están bloqueados. En tu iPhone abre Configuración, Notificaciones, Guerrero y permítelos.',
  activos: `Activados. Te aviso a las ${HORA}`,
  caidos: 'Se desactivaron. Actívalos otra vez para seguir recibiéndolos.',
  'sin token': 'Conecta primero tu repositorio: desde ahí se mandan los avisos.',
  apagados: `Te aviso a las ${HORA} los días que te falte ejercicio, y los domingos para subir tu Excel.`,
}

export function Recordatorios({ avisos, alInstalar }: { avisos: Avisos; alInstalar: () => void }) {
  const { situacion, ocupado, error, activar, desactivar } = avisos
  if (!situacion) return null
  return (
    <section className="recordatorios">
      <h2>Recordatorios</h2>
      <p role="status">{TEXTOS[situacion]}</p>
      {error && <p className="nota" role="alert">{error}</p>}
      {situacion === 'sin instalar' && <button type="button" className="secundario" onClick={alInstalar}>Cómo instalarla</button>}
      {(situacion === 'apagados' || situacion === 'caidos') && (
        <button type="button" className="principal" disabled={ocupado} onClick={() => void activar()}>
          {ocupado ? 'Activando…' : situacion === 'caidos' ? 'Reactivar recordatorios' : 'Activar recordatorios'}
        </button>
      )}
      {situacion === 'activos' && (
        <button type="button" className="secundario" disabled={ocupado} onClick={() => void desactivar()}>
          {ocupado ? 'Guardando…' : 'Desactivar recordatorios'}
        </button>
      )}
    </section>
  )
}
