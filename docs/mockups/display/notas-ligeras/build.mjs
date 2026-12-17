// Bundles the app's own desk as it is today with this mockup's harness, into ./app. "Hoy" is the app's real code and
// CSS. Only two files are swapped, and both hand over to the app's own while "Hoy" is on: the note animations and the ink.
// Run from the repo root: node docs/mockups/display/notas-ligeras/build.mjs
// Do not run it again once the app itself changes: it would replace the "before" that was measured.
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'
const here = (p) => fileURLToPath(new URL(p, import.meta.url))
const SWAP = { './noteMotion': here('./src/noteMotion.js'), './Ink': here('./src/Ink.jsx') }
const swap = {
  name: 'light-notes',
  enforce: 'pre',
  resolveId: (id, from) => (/\/src\/display\/(Desk|Notebook)\.tsx$/.test(from ?? '') ? SWAP[id] : undefined),
}
await build({
  configFile: false,
  root: here('.'),
  base: './',
  publicDir: false,
  plugins: [swap, react()],
  define: { __COMMIT__: '"mockup"' },
  build: {
    outDir: here('./app'), emptyOutDir: true, assetsInlineLimit: 0, chunkSizeWarningLimit: 2000,
    rolldownOptions: { input: here('./src/main.jsx'), output: { entryFileNames: 'main.js', assetFileNames: '[name][extname]', chunkFileNames: '[name].js' } },
  },
})
