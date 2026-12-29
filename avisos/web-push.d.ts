// Solo lo que se usa aquí.
declare module 'web-push' {
  export function sendNotification(
    suscripcion: { endpoint: string; keys: { p256dh: string; auth: string } }, texto: string,
    opciones: { vapidDetails: { subject: string; publicKey: string; privateKey: string }; TTL: number; urgency: 'high'; timeout: number },
  ): Promise<{ statusCode: number }>
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string }
}
