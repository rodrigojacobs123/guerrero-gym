import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { artePrivado } from './vite/arte-privado.ts'

export default defineConfig({
  plugins: [react(), artePrivado()],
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
    include: ['src/**/*.test.ts', 'vite/**/*.test.ts', 'scripts/**/*.test.{mjs,ts}'],
  },
})
