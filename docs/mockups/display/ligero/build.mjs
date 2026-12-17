// Copies what the app ships today into ./real, so "Hoy" in this mockup is the app's own code and CSS, not a redrawing.
// Run from the repo root: node docs/mockups/display/ligero/build.mjs
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import ts from 'typescript'
const out = new URL('./real/', import.meta.url)
const put = (name, text) => writeFileSync(new URL(name, out), text)

const js = (path, edit = (s) => s) => {
  const { outputText } = ts.transpileModule(readFileSync(path, 'utf8'), { compilerOptions: { target: 'ES2020', module: 'ESNext' } })
  const name = path.split('/').pop().replace('.ts', '.js')
  put(name, edit(outputText).replace(/from '(?:\.\.?\/)(?:[\w]+\/)*(\w+)'/g, "from './$1.js'").replace(/import \{[^}]*\} from 'react';?/, "import { useEffect, useEffectEvent, useLayoutEffect } from './react.js';"))
}
// The hooks are never rendered here: useRemote runs once, as an effect would.
put('react.js', 'export const useEffect = (f) => f()\nexport const useLayoutEffect = useEffect\nexport const useEffectEvent = (f) => f\n')
js('src/display/deskLayout.ts')
js('src/display/motion.ts')
js('src/display/perf.ts')
js('src/display/perfRecorder.ts')
js('src/display/remoteKeys.ts')
js('src/display/remote.ts')
js('src/components/teletypeMotion.ts')

const css = ['tokens', 'base', 'components', 'polaroid', 'display', 'teletype'].map((n) => `/* ===== ${n}.css ===== */\n` + readFileSync(`src/styles/${n}.css`, 'utf8')).join('\n')
// The measuring run moves focus from a script, which does not always count as :focus-visible.
put('hoy.css', css.replace(/^@import.*$/gm, '').replace(/\.dk-polaroid:focus-visible/g, '.dk-polaroid:focus'))

const font = (pkg, weight) => copyFileSync(`node_modules/@fontsource/${pkg}/files/${pkg}-latin-${weight}-normal.woff2`, new URL(`${pkg}-${weight}.woff2`, out))
font('league-gothic', 400); font('atkinson-hyperlegible', 400); font('atkinson-hyperlegible', 700)
font('jetbrains-mono', 400); font('jetbrains-mono', 700); font('caveat', 600)
