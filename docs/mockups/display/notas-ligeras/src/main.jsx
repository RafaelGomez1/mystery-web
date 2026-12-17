import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource/caveat/latin-600.css'
import '@fontsource/atkinson-hyperlegible/latin-400.css'
import '@fontsource/atkinson-hyperlegible/latin-700.css'
import '@fontsource/league-gothic/latin-400.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import '../../../../../src/styles/tokens.css'
import '../../../../../src/styles/base.css'
import '../../../../../src/styles/components.css'
import '../../../../../src/styles/pages.css'
import '../../../../../src/styles/lead.css'
import '../../../../../src/styles/display.css'
import '../../../../../src/i18n'
import { Desk } from '../../../../../src/display/Desk'
import { buildColumns, viewsFor } from '../../../../../src/display/displayModel'
import { listen } from '../../../../../src/display/perf'
import { PerfRecorder } from '../../../../../src/display/perfRecorder'
import { PhoneDevice } from '../../../../../src/display/PhoneDevice'
import { useRemote } from '../../../../../src/display/remote'
import { sound } from '../../../../../src/display/sound'
import { StageBand } from '../../../../../src/display/StageBand'
import { useMediaQuery } from '../../../../../src/display/useMediaQuery'
import { ViewNav } from '../../../../../src/display/ViewNav'
import { BEFORE, LIGHT, TODAY, now } from './look'

/* ---------- An invented case ---------- */
const NAMES = ['Aurora Lis', 'Elías Corvo', 'Maximiliano Fernández de Valcárcel', 'Inés Valcárcel', 'Don Aurelio', 'Mercedes Ortiz']
const PEOPLE = NAMES.map((name, i) => ({ id: `c${i}`, name, imageUrl: `img/sospechoso-${i + 1}.jpg` }))
const POSTITS = [['Dice que no oyó el teléfono.'], ['Vio a alguien en el andén'], ['Guantes', 'Salió a las 3:05'], ['Discutió con la víctima'], ['Dormía en casa'], ['Tenía llave']]
const LINES = ['El reloj del andén se paró a las 3:10.', 'Preguntar quién tenía llave de la cabina.', 'La lámpara estaba encendida.']
const BASE = { postits: POSTITS.map((list, i) => list.map((text, n) => ({ id: `c${i}n${n}`, text }))), lines: LINES.map((text, i) => ({ id: `g${i}`, text })) }
const STAGE = { id: 's3', number: 3, title: 'La última llamada', totalStages: 3, isLastStage: true, challenge: { type: 'culpritSelection' }, hints: [] }
const nothing = () => {}
/** The phone asks a server this page does not have: an empty inbox, with no request in the middle of a note. */
window.fetch = async () => new Response('{"entries":[]}', { headers: { 'Content-Type': 'application/json' } })

/* ---------- The six things that happen to a note. Each needs the base board, or one where it can still happen ---------- */
const edit = (list, id, a, b) => list.map((n) => (n.id === id ? { ...n, text: n.text === a ? b : a } : n))
const postit = (notes, who, change) => ({ ...notes, postits: notes.postits.map((list, i) => (i === who ? change(list) : list)) })
const ACTIONS = {
  postitAdd: { set: 'Post-it', name: 'Escribir', can: (n) => n.postits[1].length < 3, go: (n) => postit(n, 1, (l) => [...l, { id: `c1n${l.length}`, text: l.length % 2 ? 'Su coartada no encaja con el último tren' : 'Miente sobre la hora' }]) },
  postitEdit: { set: 'Post-it', name: 'Cambiar', can: (n) => n.postits[0].length > 0, go: (n) => postit(n, 0, (l) => edit(l, 'c0n0', 'Dice que no oyó el teléfono.', 'Sí oyó el teléfono, a las 2:50')) },
  postitRemove: { set: 'Post-it', name: 'Tirar', can: (n) => n.postits[3].length > 0, go: (n) => postit(n, 3, () => []) },
  bookAdd: { set: 'Libreta', name: 'Escribir', can: (n) => n.lines.length < 4, go: (n) => ({ ...n, lines: [...n.lines, { id: 'g9', text: 'Nadie revisó el último vagón.' }] }) },
  bookEdit: { set: 'Libreta', name: 'Cambiar', can: (n) => n.lines.some((l) => l.id === 'g1'), go: (n) => ({ ...n, lines: edit(n.lines, 'g1', LINES[1], 'Solo el jefe de estación tenía llave.') }) },
  bookRemove: { set: 'Libreta', name: 'Borrar', can: (n) => n.lines.some((l) => l.id === 'g0'), go: (n) => ({ ...n, lines: n.lines.filter((l) => l.id !== 'g0') }) },
}
const FLAT = { ...LIGHT, tirar: 'plano' }

/* ---------- Measuring ---------- */
const LAPS = { todo: 3, capas: 5 }
/** Putting the note back among the others comes right after its animation: watched too, apart. */
const AFTER_MS = 600
const PLANS = {
  todo: Object.keys(ACTIONS).flatMap((action) => [
    { action, name: 'Hoy', look: TODAY },
    ...(action === 'postitRemove' ? [{ action, name: 'Bola ligera', look: LIGHT }, { action, name: 'Hoja plana', look: FLAT }] : [{ action, name: 'Ligero', look: LIGHT }]),
  ]),
  // The post-its again, with every one drawn on its own: is that what the first moments cost?
  capas: [
    { action: 'postitAdd', name: 'Ligero v2', look: BEFORE },
    { action: 'postitAdd', name: 'Capas propias', look: LIGHT },
    { action: 'postitEdit', name: 'Ligero v2', look: BEFORE },
    { action: 'postitEdit', name: 'Capas propias', look: LIGHT },
    { action: 'postitRemove', name: 'Bola v2', look: BEFORE },
    { action: 'postitRemove', name: 'Bola, capas propias', look: LIGHT },
    { action: 'postitRemove', name: 'Hoja, capas propias', look: FLAT },
  ],
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Counts the times the page was hidden: a browser draws nothing then, and slows its timers to one a second. */
let hides = 0
document.addEventListener('visibilitychange', () => { if (document.hidden) hides++ })
const unseen = () => document.hidden
/** A page that says it is seen but draws no frame (a covered window) counts as hidden too. */
const draws = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), wait(1500).then(() => false)])

/** The app's own recorder for the next note, plus how far into it the longest freeze came. */
function record() {
  return new Promise((resolve) => {
    listen((name) => {
      const recorder = new PerfRecorder(), start = performance.now(), end = recorder.begin(name, start)
      let on = true, last = start, worst = 0, at = 0, ended = false, after = 0
      const step = (t) => { if (ended) after = Math.max(after, t - last); else if (t - last > worst) { worst = t - last; at = last - start } last = t }
      const tick = () => { if (!on) return; const t = performance.now(); if (!ended) recorder.frame(t); step(t); requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
      return () => {
        if (ended) return
        const t = performance.now()
        step(t); end(t); listen(null); ended = true
        const { freeze, lost } = recorder.figures().spans[name]
        setTimeout(() => { on = false; resolve({ freeze, lost, at: at / (t - start), after }) }, AFTER_MS)
      }
    })
  })
}

/** Back on a remote: LG and Samsung send it as a bare key code. */
const isBack = (e) => ['Escape', 'Backspace', 'GoBack', 'BrowserBack'].includes(e.key) || [461, 10009].includes(e.keyCode)

function App() {
  useRemote()
  const [look, setLook] = useState(LIGHT)
  const [toss, setToss] = useState('bola')
  // One state, so that the board and the signal that plays the change arrive together, as in the app.
  const [desk, setDesk] = useState({ key: 0, signal: 0, notes: BASE, columns: columnsOf(BASE) })
  const [progress, setProgress] = useState(null)
  const [results, setResults] = useState(null)
  const compact = useMediaQuery('(max-width: 899px)')
  const measureButton = useRef(null)
  const run = useRef(null)

  const wear = useCallback((next) => {
    now.look = next
    Object.assign(document.body.dataset, next)
  }, [])
  useEffect(() => { if (!progress) wear(look === TODAY ? TODAY : { ...LIGHT, tirar: toss }) }, [look, toss, progress, wear])

  /** The base board again, with nothing playing. */
  const reset = () => flushSync(() => setDesk((d) => ({ key: d.key + 1, signal: 0, notes: BASE, columns: columnsOf(BASE) })))
  const act = (action) => setDesk((d) => { const notes = ACTIONS[action].go(d.notes); return { ...d, signal: d.signal + 1, notes, columns: columnsOf(notes) } })
  const play = async (action) => {
    sound.unlock()
    if (!ACTIONS[action].can(desk.notes)) { reset(); await wait(700) }
    act(action)
  }

  const measure = async (plan) => {
    sound.unlock()
    const cases = PLANS[plan], mine = { canceled: false }
    run.current = mine
    // The first two only warm up (letters and sounds still being read) and are not counted.
    const order = [cases[0], cases[1], ...Array.from({ length: LAPS[plan] }, (_, lap) => cases.map((_, i) => cases[(i + lap * 2) % cases.length])).flat()]
    const runs = []
    for (let i = 0; i < order.length; i++) {
      const c = order[i]
      while (!mine.canceled && (unseen() || !(await draws()))) { setProgress('En pausa: esta página tiene que estar a la vista · Atrás: cancelar'); await wait(500) }
      if (mine.canceled) break
      const before = hides
      setProgress(`Midiendo ${i + 1} de ${order.length} · Atrás: cancelar`)
      wear(c.look)
      reset()
      await wait(1300)
      if (mine.canceled) break
      const done = record()
      act(c.action)
      const figures = await Promise.race([done, wait(12000).then(() => null)])
      await wait(250)
      if (mine.canceled) break
      // Hidden half way through, or not drawn at all: the figures mean nothing, so this one is played again.
      if (hides !== before || unseen() || figures?.lost >= 0.999) { i--; continue }
      if (figures && i > 1) runs.push({ ...c, ...figures })
    }
    listen(null)
    run.current = null
    reset()
    setProgress(null)
    if (!mine.canceled) setResults({ cases, runs })
  }
  useEffect(() => {
    if (!progress) return
    // Nothing else on the remote while it measures: it would be measured too.
    const keys = (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); e.stopImmediatePropagation(); if (isBack(e) && run.current) { run.current.canceled = true; setProgress('Cancelando…') } }
    addEventListener('keydown', keys, true)
    return () => removeEventListener('keydown', keys, true)
  }, [progress])

  const buttons = (set) => Object.entries(ACTIONS).filter(([, a]) => a.set === set).map(([id, a]) => <button key={id} type="button" aria-label={`${set}: ${a.name}`} onClick={() => void play(id)}>{a.name}</button>)
  return (
    <>
      <div className="mk" role="toolbar" aria-label="Controles de la maqueta" inert={Boolean(progress)}>
        <div className="mk__set">
          <button type="button" aria-pressed={look === TODAY} onClick={() => setLook(TODAY)}>Hoy</button>
          <button type="button" aria-pressed={look !== TODAY} onClick={() => setLook(LIGHT)}>Ligero</button>
        </div>
        <div className="mk__set"><span>Post-it</span>{buttons('Post-it')}</div>
        <div className="mk__set"><span>Libreta</span>{buttons('Libreta')}</div>
        <div className="mk__set">
          <button type="button" disabled={look === TODAY} onClick={() => setToss(toss === 'bola' ? 'plano' : 'bola')}>Tirar: {toss === 'bola' ? 'bola' : 'hoja'}</button>
        </div>
        <div className="mk__set">
          <button ref={measureButton} type="button" onClick={() => void measure('capas')}>Medir</button>
          <button type="button" onClick={() => void measure('todo')}>Todo</button>
        </div>
        <span className="mk-version" title="Versión 3">v3</span>
      </div>
      <div className="display">
        <StageBand stage={STAGE} stageFailed={false} stream="open" detectives={4} />
        <div className="display__body" data-view="board">
          <main className="display__main">
            <ViewNav views={viewsFor(false)} view="board" onSelect={nothing} legend={false} />
            <section className="display__panel" role="tabpanel" id="view-panel-board" aria-labelledby="view-tab-board">
              <Desk key={desk.key} columns={desk.columns} general={desk.notes.lines} compact={compact} status="ready" liveSignal={desk.signal} onRetry={nothing} />
            </section>
          </main>
          <aside className="display__dock">
            <PhoneDevice investigationId="mockup" characters={PEOPLE} signal={NO_SIGNAL} hints={NO_HINTS} suspended={false} compact={compact} views={viewsFor(false)} />
          </aside>
        </div>
      </div>
      {progress && <p className="mk-note" role="status">{progress}</p>}
      {results && <Results {...results} onClose={() => { setResults(null); setTimeout(() => measureButton.current?.focus()) }} />}
    </>
  )
}
const NO_SIGNAL = { count: 0, type: null }, NO_HINTS = []
const columnsOf = (notes) => buildColumns(PEOPLE, { generalNotes: notes.lines, characterNotes: PEOPLE.map((p, i) => ({ characterId: p.id, name: p.name, notes: notes.postits[i] })).filter((c) => c.notes.length) })

const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0
const Ms = ({ n }) => <td className={n > 100 ? 'is-over' : undefined}>{Math.round(n)}</td>

function Results({ cases, runs, onClose }) {
  const close = useRef(null)
  useEffect(() => close.current?.focus(), [])
  return (
    <div className="mk-results" role="dialog" aria-modal="true" aria-labelledby="mk-title" data-remote-scope onKeyDown={(e) => { if (isBack(e)) { e.preventDefault(); onClose() } }}>
      <h2 id="mk-title">Resultado</h2>
      <p>Versión 3 · Chrome {navigator.userAgent.match(/Chrome\/(\d+)/)?.[1] ?? '?'} · {innerWidth}×{innerHeight} a {devicePixelRatio}x. Parón más largo en ms (meta: 100). «Cuándo»: en qué momento de la animación llegó el peor, de 0% a 100%. «Después»: peor parón justo al acabar, con todo quieto.</p>
      <table>
        <thead><tr><th>Acción</th><th>Versión</th><th>Veces</th><th>Típico</th><th>Peor</th><th>Cuándo</th><th>Perdido</th><th>Después</th></tr></thead>
        <tbody>
          {cases.map((c, i) => {
            const mine = runs.filter((r) => r.action === c.action && r.name === c.name)
            const first = cases[i - 1]?.action !== c.action, worst = mine.reduce((a, b) => (b.freeze > (a?.freeze ?? -1) ? b : a), null)
            return <tr key={c.action + c.name} className={first ? 'is-first' : undefined}><td>{first && `${ACTIONS[c.action].set}: ${ACTIONS[c.action].name.toLowerCase()}`}</td><td>{c.name}</td><td>{mine.length}</td><Ms n={mid(mine.map((r) => r.freeze))} /><Ms n={worst?.freeze ?? 0} /><td>{Math.round((worst?.at ?? 0) * 100)}%</td><td>{Math.round(mid(mine.map((r) => r.lost)) * 100)}%</td><td>{Math.round(Math.max(0, ...mine.map((r) => r.after)))}</td></tr>
          })}
        </tbody>
      </table>
      <button ref={close} type="button" onClick={onClose}>Cerrar</button>
    </div>
  )
}

// Both are used for the first time in the middle of an animation: read and unpacked before.
const ball = new Image()
ball.src = 'img/bola.png'
void ball.decode().catch(nothing)
sound.preload()
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <App />
  </QueryClientProvider>,
)
