// Dibuja los tres iconos públicos: un rayo dorado dentro de un aura azul en llamas. Uso: node scripts/iconos.mjs
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

// Todo lo importante cabe en el 80 % central, que es lo que queda si el sistema recorta el icono en círculo.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="aura"><stop offset="0" stop-color="#4f92ff" stop-opacity=".95"/><stop offset=".45" stop-color="#2b5fd0" stop-opacity=".55"/><stop offset="1" stop-color="#070a14" stop-opacity="0"/></radialGradient>
    <linearGradient id="oro" x2=".5" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#f2b632"/><stop offset="1" stop-color="#d98a12"/></linearGradient>
  </defs>
  <rect width="512" height="512" fill="#070a14"/>
  <circle cx="256" cy="270" r="250" fill="url(#aura)"/>
  <path d="M256 40c10 52 34 74 58 96 4-26 14-44 32-60-4 48 18 74 38 108 8-14 12-26 26-38-4 40 14 66 14 118 0 104-72 178-168 178S88 368 88 264c0-52 18-78 14-118 14 12 18 24 26 38 20-34 42-60 38-108 18 16 28 34 32 60 24-22 48-44 58-96Z" fill="#2f6be0"/>
  <path d="M256 130c8 34 24 50 42 66 6-14 12-24 24-34 0 32 14 50 28 72 6-8 10-14 18-22 0 24 10 36 10 66 0 78-52 130-122 130s-122-52-122-130c0-30 10-42 10-66 8 8 12 14 18 22 14-22 28-40 28-72 12 10 18 20 24 34 18-16 34-32 42-66Z" fill="#0d1a3f"/>
  <path d="M292 108 164 284h84l-34 126 140-190h-90l28-112Z" fill="url(#oro)" stroke="#070a14" stroke-width="12" stroke-linejoin="round" paint-order="stroke"/>
</svg>`

await mkdir('public', { recursive: true })
const navegador = await chromium.launch()
for (const lado of [180, 192, 512]) {
  const pagina = await navegador.newPage({ viewport: { width: lado, height: lado } })
  await pagina.setContent(`<style>body{margin:0}svg{display:block;width:${lado}px}</style>${SVG}`)
  await pagina.screenshot({ path: `public/icono-${lado}.png` })
}
await navegador.close()
