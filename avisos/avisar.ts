// La corre GitHub Actions desde el repo privado. Uso: node avisos/avisar.ts [--prueba]
import * as webpush from 'web-push'
import { LLAVE_PUBLICA } from '../src/avisos/llave.ts'
import { crearRepo } from '../src/datos/github.ts'
import { recordar } from './envio.ts'

const pedir = (nombre: string) => {
  const valor = process.env[nombre]
  if (!valor) throw new Error(`Falta ${nombre}.`)
  return valor
}

const vapidDetails = { subject: 'https://rodrigojacobs123.github.io/guerrero-gym/', publicKey: LLAVE_PUBLICA, privateKey: pedir('LLAVE_PRIVADA_AVISOS') }
const TRES_HORAS = 3 * 3600

const bien = await recordar({
  repo: crearRepo(pedir('GITHUB_TOKEN')),
  ahora: () => new Date(),
  dormir: (ms) => new Promise((listo) => setTimeout(listo, ms)),
  enviar: (suscripcion, texto) => webpush
    .sendNotification(suscripcion, texto, { vapidDetails, TTL: TRES_HORAS, urgency: 'high', timeout: 20_000 })
    .then((r) => r.statusCode, (e: { statusCode?: number }) => e.statusCode ?? 0),
  decir: (texto) => console.log(texto),
  prueba: process.argv.includes('--prueba'),
})
process.exitCode = bien ? 0 : 1
