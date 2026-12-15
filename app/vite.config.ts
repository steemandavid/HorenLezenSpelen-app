import { defineConfig } from 'vite'

// VITE_DEMO=1: the demo build (tools/build_demo.sh): its own public folder with only the example
// piece (no book material) and its own output folder, uploaded to /trompet/demo/
const demo = process.env.VITE_DEMO === '1'

export default defineConfig({
  base: './',
  publicDir: demo ? '.demo-public' : 'public',
  server: { host: true, port: demo ? 5181 : 5180 },
  optimizeDeps: { exclude: ['verovio'] },
  build: { target: 'es2022', outDir: demo ? 'dist-demo' : 'dist' },
})
