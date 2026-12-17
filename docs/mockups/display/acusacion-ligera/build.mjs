// Bundles the app's own components as they are today with this mockup's harness, into ./app. "Hoy" is the app's real
// code and CSS, not a redrawing. Run from the repo root: node docs/mockups/display/acusacion-ligera/build.mjs
// Do not run it again once the app itself changes: it would replace the "before" that was measured.
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
await build({
  configFile: false,
  root: here('.'),
  base: './',
  publicDir: false,
  plugins: [react()],
  define: { __COMMIT__: '"mockup"' },
  build: {
    outDir: here('./app'), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000,
    rolldownOptions: { input: here('./src/main.jsx'), output: { entryFileNames: 'main.js', assetFileNames: '[name][extname]', chunkFileNames: '[name].js' } },
  },
})
