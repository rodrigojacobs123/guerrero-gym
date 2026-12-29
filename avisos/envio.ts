import { SUSCRIPCION, CARPETA, ULTIMO, vencio, type ArchivoSuscripcion, type Suscripcion, type UltimoAviso } from '../src/avisos/archivos.ts'
import { queAvisar, type AvisoDiario } from '../src/avisos/decidir.ts'
import { aDatos } from '../src/datos/acciones.ts'
import { juntar } from '../src/datos/archivos.ts'
import { Conflicto, type Repo } from '../src/datos/github.ts'
import { REGLAS, type Reglas } from '../src/reglas/config.ts'
import { fechaMexico } from '../src/reglas/fechas.ts'

const APP = 'https://rodrigojacobs123.github.io/guerrero-gym/'
const MARCAS = 'datos/marcas.json'
const INTENTOS = 3
const ENTRE_INTENTOS = 5000

export type Entorno = {
  repo: Repo
  ahora(): Date
  dormir(ms: number): Promise<void>
  /** Entrega el mensaje cifrado y devuelve el estado HTTP. */
  enviar(suscripcion: Suscripcion, texto: string): Promise<number>
  /** Queda en el registro de GitHub: nunca datos personales ni la suscripción. */
  decir(texto: string): void
  /** Manda un aviso de prueba ahora, sin contarlo como el del día. */
  prueba: boolean
}

type Paso = { paso: 'esperar'; ms: number } | { paso: 'decidir' } | { paso: 'terminar' }

/** Milisegundos desde la medianoche de México. */
function horaDelDia(ahora: Date, reglas: Reglas): number {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: reglas.zonaHoraria, hourCycle: 'h23', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ahora)
  const parte = (tipo: string) => Number(partes.find((p) => p.type === tipo)!.value)
  return ((parte('hour') * 60 + parte('minute')) * 60 + parte('second')) * 1000 + ahora.getMilliseconds()
}

/** GitHub puede arrancar tarde, dos veces o nunca: esto deja como máximo un aviso por día. */
export function siguientePaso({ ahora, ultimo, reglas = REGLAS }: { ahora: Date; ultimo: UltimoAviso | null; reglas?: Reglas }): Paso {
  const { hora, horaLimite } = reglas.avisos
  const yaTermino = ultimo?.fecha === fechaMexico(ahora, reglas) && ['enviado', 'vencida'].includes(ultimo.resultado)
  const transcurrido = horaDelDia(ahora, reglas)
  if (yaTermino || transcurrido >= horaLimite * 3_600_000) return { paso: 'terminar' }
  const falta = hora * 3_600_000 - transcurrido
  return falta > 0 ? { paso: 'esperar', ms: falta } : { paso: 'decidir' }
}

/** Formato declarativo de WebKit: iOS lo muestra y abre la dirección sin correr código de la app. */
export const mensaje = ({ titulo, cuerpo, ir }: AvisoDiario) => JSON.stringify({
  web_push: 8030,
  notification: { title: titulo, body: cuerpo, lang: 'es-MX', navigate: `${APP}?ir=${ir}` },
})

async function leerTodo(repo: Repo) {
  const rutas = new Set([...await repo.listar(CARPETA), ...await repo.listar('datos')].map((a) => a.ruta))
  const leer = async (ruta: string) => rutas.has(ruta) ? (await repo.leer(ruta)).contenido : null
  const [suscrito, ultimo, marcas] = await Promise.all([SUSCRIPCION, ULTIMO, MARCAS].map(leer))
  return {
    suscrito: suscrito as ArchivoSuscripcion | null,
    ultimo: ultimo as UltimoAviso | null,
    marcas: marcas ? aDatos(juntar({ [MARCAS]: marcas })).marcas : [],
  }
}

/** Si el teléfono guarda al mismo tiempo, se vuelve a intentar: sin esta nota habría un aviso doble. */
async function anotar(repo: Repo, nota: UltimoAviso) {
  for (let intento = 1; ; intento++) {
    const sha = (await repo.listar(CARPETA)).find((a) => a.ruta === ULTIMO)?.sha ?? null
    try {
      return await repo.escribir(ULTIMO, nota, sha)
    } catch (e) {
      if (!(e instanceof Conflicto) || intento === INTENTOS) throw e
    }
  }
}

async function entregar({ enviar, dormir, decir }: Entorno, suscripcion: Suscripcion, aviso: AvisoDiario): Promise<'enviado' | 'vencida' | 'fallo'> {
  for (let intento = 1; intento <= INTENTOS; intento++) {
    // El mensaje del error puede traer la dirección del teléfono: no se imprime.
    const estado = await enviar(suscripcion, mensaje(aviso)).catch(() => 0)
    if (estado >= 200 && estado < 300) return 'enviado'
    if (estado === 404 || estado === 410) return 'vencida'
    decir(`Intento ${intento}: ${estado ? `Apple respondió ${estado}` : 'sin conexión'}.`)
    if (estado && estado < 500 && estado !== 429) return 'fallo'
    if (intento < INTENTOS) await dormir(ENTRE_INTENTOS)
  }
  return 'fallo'
}

/** false si algo falló: así GitHub manda su correo de error. */
export async function recordar(entorno: Entorno): Promise<boolean> {
  const { repo, ahora, dormir, decir, prueba } = entorno
  for (;;) {
    const { suscrito, ultimo, marcas } = await leerTodo(repo)
    if (!suscrito?.suscripcion) {
      decir('No hay suscripción. Activa los recordatorios en Ajustes.')
      return !prueba
    }
    if (prueba) {
      const resultado = await entregar(entorno, suscrito.suscripcion, { titulo: 'Prueba de Guerrero', cuerpo: 'Tus recordatorios funcionan.', ir: 'inicio' })
      decir(`Prueba: ${resultado}.`)
      return resultado === 'enviado'
    }
    if (vencio(suscrito, ultimo)) {
      decir('La suscripción venció. Hay que activarla otra vez en Ajustes.')
      return true
    }
    const siguiente = siguientePaso({ ahora: ahora(), ultimo })
    if (siguiente.paso === 'terminar') {
      decir('Hoy ya no hay nada que enviar.')
      return true
    }
    const aviso = queAvisar(marcas, ahora())
    if (siguiente.paso === 'esperar') {
      if (!aviso) {
        decir('Hoy no toca aviso.')
        return true
      }
      decir('Esperando a la hora del aviso.')
      await dormir(siguiente.ms)
      continue // se vuelve a leer todo: quizá ya marcó
    }
    const resultado = aviso ? await entregar(entorno, suscrito.suscripcion, aviso) : 'sin aviso'
    const momento = ahora()
    await anotar(repo, { version: 1, fecha: fechaMexico(momento), momento: momento.toISOString(), resultado })
    decir(`Resultado: ${resultado}.`)
    return resultado !== 'fallo'
  }
}
