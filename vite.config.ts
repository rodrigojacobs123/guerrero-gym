import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { artePrivado } from './vite/arte-privado.ts'

export default defineConfig({
  plugins: [react(), artePrivado()],
  server: {
    fs: {
      // Vite serviría cualquier archivo del proyecto; aquí se cierra lo personal.
      deny: ['.env', '.env.*', '**/privado/**', '**/docs/**', '**/capturas/**', '**/.git/**', '*.xlsx'],
    },
    watch: { ignored: ['**/privado/**', '**/.venv/**', '**/capturas/**'] },
  },
  test: {
    include: ['src/**/*.test.ts', 'vite/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
})
