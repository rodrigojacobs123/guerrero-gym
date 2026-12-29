import { vencio, type ArchivoSuscripcion, type UltimoAviso } from './archivos.ts'

export type Situacion = 'sin instalar' | 'no compatible' | 'bloqueados' | 'activos' | 'caidos' | 'sin token' | 'apagados'
export type EnRepo = { archivo: ArchivoSuscripcion | null; ultimo: UltimoAviso | null }

export type Datos = {
  sinInstalar: boolean
  compatible: boolean
  permiso: NotificationPermission
  conToken: boolean
  /** La dirección que este teléfono dejó guardada en el repo, o null si nunca los activó o los desactivó. */
  confirmada: string | null
  /** La que iOS tiene ahora. */
  local: string | null
  /** null mientras no se haya podido leer, por ejemplo sin señal. */
  enRepo: EnRepo | null
}

export function situacion({ sinInstalar, compatible, permiso, conToken, confirmada, local, enRepo }: Datos): Situacion {
  if (sinInstalar) return 'sin instalar'
  if (!compatible) return 'no compatible'
  if (permiso === 'denied') return 'bloqueados'
  if (confirmada) {
    const sigueEnElRepo = !enRepo?.archivo
      || (enRepo.archivo.suscripcion?.endpoint === confirmada && !vencio(enRepo.archivo, enRepo.ultimo))
    return local === confirmada && sigueEnElRepo ? 'activos' : 'caidos'
  }
  return conToken ? 'apagados' : 'sin token'
}
