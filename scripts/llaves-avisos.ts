// Crea la llave que identifica a quien manda los recordatorios. Se corre una sola vez: npm run avisos:llaves
// La privada va directo a los secretos de GitHub, por la entrada estándar: no se imprime ni se guarda en ningún archivo.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { LLAVE_PUBLICA } from '../src/avisos/llave.ts'

const SECRETO = 'LLAVE_PRIVADA_AVISOS'
const REPO = 'rodrigojacobs123/guerrero-gym-datos'
const ARCHIVO = fileURLToPath(new URL('../src/avisos/llave.ts', import.meta.url))

export type Entorno = {
  generar(): { publicKey: string; privateKey: string }
  publicaActual(): string
  secretos(): string[]
  guardarSecreto(privada: string): void
  escribirPublica(publica: string): void
  decir(texto: string): void
}

export function crearLlaves({ generar, publicaActual, secretos, guardarSecreto, escribirPublica, decir }: Entorno): void {
  if (publicaActual() || secretos().includes(SECRETO))
    throw new Error('Ya hay una llave. Si la cambias, los recordatorios activos dejan de llegar. No cambié nada.')
  const { publicKey, privateKey } = generar()
  guardarSecreto(privateKey) // primero: si GitHub falla, la app no queda con una llave que nadie tiene
  escribirPublica(publicKey)
  decir('Listo. La llave privada quedó como secreto en tu repositorio privado y la pública en la app.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { generateVAPIDKeys } = await import('../avisos/llaves.ts')
  try {
    crearLlaves({
      generar: generateVAPIDKeys,
      publicaActual: () => LLAVE_PUBLICA,
      secretos: () => (JSON.parse(execFileSync('gh', ['secret', 'list', '-R', REPO, '--json', 'name'], { encoding: 'utf8' })) as { name: string }[]).map((s) => s.name),
      guardarSecreto: (privada) => void execFileSync('gh', ['secret', 'set', SECRETO, '-R', REPO], { input: privada, stdio: ['pipe', 'ignore', 'inherit'] }),
      escribirPublica: (publica) => {
        const antes = readFileSync(ARCHIVO, 'utf8')
        const despues = antes.replace("LLAVE_PUBLICA = ''", `LLAVE_PUBLICA = '${publica}'`)
        if (despues === antes) throw new Error(`No encontré dónde escribir la llave pública. Avísale a Claude: ${publica}`)
        writeFileSync(ARCHIVO, despues)
      },
      decir: (texto) => console.log(texto),
    })
  } catch (e) {
    console.error((e as Error).message)
    process.exitCode = 1
  }
}
