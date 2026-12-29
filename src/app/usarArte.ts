import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { actualizarArte, arteGuardado, carpetaDe, type Vista } from '../datos/arte'
import { crearRepo } from '../datos/github'
import type { FuenteDeArte } from '../guerrero/Guerrero'
import { cinematicaPendiente, formasPorBajar, formaVisible, textoDeEspera } from './cinematica'
import type { AppGuerrero } from './usarGuerrero'

const VISTAS: Vista[] = ['frente', 'espalda']
const carpeta = (forma: number) => `forma${forma}`

/** null si todavía no hay arte en el teléfono; undefined mientras se busca. */
export type Fuentes = Record<Vista, FuenteDeArte | null | undefined>
const BUSCANDO: Fuentes = { frente: undefined, espalda: undefined }

export type ArteDeFormas = {
  /** La forma que se dibuja en Inicio. */
  visible: number
  fuentes: Fuentes
  /** Bajando algo que ya se podría ver. */
  descargando: boolean
  /** Formas alcanzadas cuyo frente está en el teléfono. */
  conArte: number[]
  frenteDe(forma: number): FuenteDeArte | null
  /** La última evolución vista, y la que falta enseñar. */
  vista: number
  pendiente: number | null
  alVer(forma: number): void
  /** Su dibujo no abre: por ahora se usa el de la forma anterior. */
  descartar(forma: number): void
  /** No la vuelve a ofrecer hasta que se abra la app otra vez. */
  posponer(): void
  /** Por qué todavía no se ve la forma alcanzada. */
  espera: string | null
}

/** En desarrollo, si el teléfono no tiene arte, sale de la carpeta privada de la Mac. */
async function deLaMac(forma: number, vista: Vista): Promise<FuenteDeArte | null> {
  if (!import.meta.env.DEV) return null
  const pedir = (archivo: string) => fetch(`/arte-privado/${carpetaDe(carpeta(forma), vista)}/${archivo}`)
  if (!(await pedir('zonas.json')).ok) return null
  return async (archivo) => {
    const respuesta = await pedir(archivo)
    if (!respuesta.ok) throw new Error(archivo)
    return respuesta.blob()
  }
}

/** Muestra de inmediato el arte del teléfono y, una vez por sesión, busca si hay uno nuevo de cada forma. */
export function usarArte({ almacen, sincro, estado }: AppGuerrero): ArteDeFormas {
  const { forma: alcanzada, puntos, siguienteUmbral } = estado
  const [guardadas, setGuardadas] = useState<Record<number, Fuentes>>({})
  const [vista, setVista] = useState<number>()
  const [pospuesta, setPospuesta] = useState(false)
  const [bajando, setBajando] = useState<number[]>([])
  const [buscadas, setBuscadas] = useState<number[]>([])
  const [danadas, setDanadas] = useState<number[]>([])
  const revisadas = useRef(new Set<number>())

  useEffect(() => {
    // Si no se puede leer, mejor no repetir una evolución que quizá ya vio.
    almacen.leerCinematicaVista().catch(() => Infinity).then(setVista)
  }, [almacen])

  useEffect(() => {
    // Con Infinity no se sabe cuál vio: no se toca.
    if (vista === undefined || !Number.isFinite(vista) || vista <= alcanzada) return
    setVista(alcanzada)
    almacen.fijarCinematicaVista(alcanzada).catch(() => {})
  }, [almacen, vista, alcanzada])

  useEffect(() => {
    let vigente = true
    const formas = Array.from({ length: alcanzada }, (_, i) => i + 1)
    const abrir = (forma: number, cara: Vista) => arteGuardado(almacen, carpeta(forma), cara).catch(() => null)
      .then(async (guardada) => guardada ?? await deLaMac(forma, cara).catch(() => null))
    const cargar = async () => {
      // Todas juntas: así no asoma una forma anterior mientras se abre la actual.
      for (const cara of VISTAS) {
        const abiertas = await Promise.all(formas.map((forma) => abrir(forma, cara)))
        if (!vigente) return
        setGuardadas((previas) => ({
          ...previas,
          // Lo que ya estaba se respeta: cambiarlo volvería a crear al guerrero.
          ...Object.fromEntries(formas.map((forma, i) => {
            const antes = previas[forma] ?? BUSCANDO
            return [forma, { ...antes, [cara]: antes[cara] ?? abiertas[i] }]
          })),
        }))
      }
    }
    void cargar()
    return () => void (vigente = false)
  }, [almacen, alcanzada])

  const porBajar = formasPorBajar(alcanzada, siguienteUmbral === null ? null : siguienteUmbral - puntos).join()
  useEffect(() => {
    if (sincro.fase !== 'al día') return
    const nuevas = porBajar.split(',').map(Number).filter((forma) => !revisadas.current.has(forma))
    if (!nuevas.length) return
    for (const forma of nuevas) revisadas.current.add(forma)
    const revisar = async () => {
      const token = await almacen.leerToken()
      if (!token) throw new Error('sin token')
      setBajando((previas) => [...previas, ...nuevas])
      const repo = crearRepo(token)
      while (nuevas.length) {
        const [forma] = nuevas
        // Primero el frente, que es lo que se ve al abrir.
        for (const cara of VISTAS) {
          if (!await actualizarArte(almacen, repo, carpeta(forma), cara)) continue
          const nueva = await arteGuardado(almacen, carpeta(forma), cara)
          if (!nueva) continue
          if (cara === 'frente') setDanadas((previas) => previas.filter((f) => f !== forma))
          setGuardadas((previas) => ({ ...previas, [forma]: { ...BUSCANDO, ...previas[forma], [cara]: nueva } }))
        }
        setBuscadas((previas) => [...previas, forma])
        // Si aún no se ha subido, se vuelve a buscar en la próxima sincronización.
        if (!await arteGuardado(almacen, carpeta(forma), 'frente')) revisadas.current.delete(forma)
        setBajando((previas) => previas.filter((f) => f !== forma))
        nuevas.shift()
      }
    }
    // Sin red se queda el arte que había; lo que faltó se vuelve a buscar en la próxima sincronización.
    revisar().catch(() => {
      for (const forma of nuevas) revisadas.current.delete(forma)
      setBajando((previas) => previas.filter((f) => !nuevas.includes(f)))
    })
  }, [almacen, sincro.fase, porBajar])

  const alVer = useCallback((forma: number) => {
    setVista((previa) => Math.max(previa ?? 1, forma))
    // Si no se pudo guardar, lo peor es verla otra vez.
    almacen.guardarCinematicaVista(forma).catch(() => {})
  }, [almacen])

  const descartar = useCallback((forma: number) => setDanadas((previas) => previas.includes(forma) ? previas : [...previas, forma]), [])

  return useMemo(() => {
    const conArte = Object.keys(guardadas).map(Number).filter((forma) => forma <= alcanzada && guardadas[forma].frente && !danadas.includes(forma))
    const visible = formaVisible(alcanzada, conArte)
    const buscandoEnTelefono = guardadas[alcanzada]?.frente === undefined
    return {
      visible,
      conArte,
      fuentes: guardadas[visible] ?? BUSCANDO,
      descargando: bajando.some((forma) => forma <= alcanzada),
      frenteDe: (forma: number) => guardadas[forma]?.frente ?? null,
      vista: vista ?? 1,
      pendiente: vista === undefined || pospuesta ? null : cinematicaPendiente(alcanzada, visible, vista),
      alVer,
      descartar,
      posponer: () => setPospuesta(true),
      espera: buscandoEnTelefono ? null : textoDeEspera({
        alcanzada, visible,
        descargando: bajando.includes(alcanzada),
        buscada: buscadas.includes(alcanzada),
        conToken: sincro.fase !== 'sin token',
        conProblema: sincro.fase === 'token' || sincro.fase === 'permiso',
        danada: danadas.includes(alcanzada),
      }),
    }
  }, [guardadas, alcanzada, vista, pospuesta, bajando, buscadas, danadas, sincro.fase, alVer, descartar])
}
