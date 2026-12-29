import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { artePrivado } from './vite/arte-privado.ts'

const NOCHE = '#070a14'
const icono = (lado: number) => ({ src: `icono-${lado}.png`, sizes: `${lado}x${lado}`, type: 'image/png' })

export default defineConfig(({ command }) => ({
  // GitHub Pages publica cada proyecto dentro de una carpeta con su nombre.
  base: command === 'build' ? '/guerrero-gym/' : '/',
  plugins: [
    react(),
    artePrivado(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Guerrero Gym', short_name: 'Guerrero', lang: 'es-MX', display: 'standalone', orientation: 'portrait',
        background_color: NOCHE, theme_color: NOCHE, icons: [icono(192), icono(512), { ...icono(512), purpose: 'maskable' }],
      },
      // Solo guarda los archivos de la app. Sin runtimeCaching, nada de GitHub entra a esta caché.
      workbox: { globPatterns: ['**/*.{js,css,html,png}'] },
    }),
  ],
  server: {
    fs: {
      // Vite serviría cualquier archivo del proyecto; aquí se cierra lo personal.
      deny: [
        '.env', '.env.*', '*.{crt,pem,key}', 'skills-lock.json',
        '**/{privado,docs,capturas,.git,.claude,.superpowers}/**',
        '*.{xlsx,xlsm,xls,csv,numbers}', '*.{heic,heif,png,jpg,jpeg,webp,gif,avif,tif,tiff,dng,mov,mp4}',
      ],
    },
    watch: { ignored: ['**/privado/**', '**/.venv/**', '**/capturas/**'] },
  },
  test: {
    include: ['src/**/*.test.ts', 'avisos/*.test.ts', 'vite/**/*.test.ts', 'scripts/**/*.test.{mjs,ts}'],
  },
}))
