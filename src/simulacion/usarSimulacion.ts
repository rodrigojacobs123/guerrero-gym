import { useMemo, useState } from 'react'
import type { AppGuerrero } from '../app/usarGuerrero'
import { aDatos } from '../datos/acciones'
import type { Almacen } from '../datos/almacen'
import { VACIO } from '../datos/tipos'
import { calcularEstado } from '../reglas/estado'
import { AL_EMPEZAR, avanzar, hastaForma } from './simular'

const nada = async () => {}
const no = async () => false

/** Solo comparte los dibujos y el token para bajarlos. Se enumera todo: así ninguna escritura nueva llega a los datos reales sin querer. */
const aislar = ({ leerToken, leerArte, guardarArte }: Almacen): Almacen => ({
  leerToken,
  leerArte,
  guardarArte,
  leer: async () => VACIO,
  cambiar: async () => VACIO,
  guardarToken: nada,
  leerCinematicaVista: async () => 1,
  guardarCinematicaVista: nada,
  fijarCinematicaVista: nada,
  leerAvisosActivos: async () => null,
  guardarAvisosActivos: nada,
})

export type Simulacion = {
  app: AppGuerrero
  semana: number
  cumplir(): void
  fallar(): void
  /** null en la última forma. */
  siguiente: (() => void) | null
}

/** La misma app con un año inventado, que vive en memoria y se pierde al salir. */
export function usarSimulacion(real: AppGuerrero): Simulacion {
  const [simulada, setSimulada] = useState(AL_EMPEZAR)
  const almacen = useMemo(() => aislar(real.almacen), [real.almacen])
  const estado = useMemo(() => calcularEstado(aDatos(simulada.guardado), simulada.ahora), [simulada])
  const { fase, mensaje } = real.sincro
  const app = useMemo<AppGuerrero>(() => ({
    almacen, estado, guardado: simulada.guardado, hoy: estado.hoy, fallo: '',
    marcar: no, marcarHoy: no, cambiarActividades: no, deshacer: no, aplicar: no,
    sincro: { fase, mensaje, ahora: nada, conectar: nada, desconectar: nada },
  }), [almacen, estado, simulada, fase, mensaje])
  return {
    app,
    semana: estado.semanas.length,
    cumplir: () => setSimulada((s) => avanzar(s, 'cumplida')),
    fallar: () => setSimulada((s) => avanzar(s, 'incumplida')),
    siguiente: estado.siguienteUmbral === null ? null : () => setSimulada((s) => hastaForma(s, estado.forma + 1)),
  }
}
