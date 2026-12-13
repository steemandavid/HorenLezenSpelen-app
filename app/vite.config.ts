import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { host: true, port: 5180 },
  optimizeDeps: { exclude: ['verovio'] },
  build: { target: 'es2022' },
})
