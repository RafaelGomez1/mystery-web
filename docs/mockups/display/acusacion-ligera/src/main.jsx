import { createElement, useCallback, useEffect, useRef, useState } from 'react'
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
import { loadCell } from '../../../../../src/components/cellDoor'
import { AccusationView } from '../../../../../src/display/AccusationView'
import { Desk } from '../../../../../src/display/Desk'
import { buildColumns, viewsFor } from '../../../../../src/display/displayModel'
import { listen } from '../../../../../src/display/perf'
import { PerfRecorder } from '../../../../../src/display/perfRecorder'
import { PhoneDevice } from '../../../../../src/display/PhoneDevice'
import { useRemote } from '../../../../../src/display/remote'
import { sound } from '../../../../../src/display/sound'
import { StageBand } from '../../../../../src/display/StageBand'
import { TapeMoment } from '../../../../../src/display/TapeMoment'
import { useMediaQuery } from '../../../../../src/display/useMediaQuery'
import { ViewNav } from '../../../../../src/display/ViewNav'
import { LightAccusation } from './LightAccusation'

/* ---------- An invented case ---------- */
const NAMES = ['Aurora Lis', 'Elías Corvo', 'Maximiliano Fernández de Valcárcel', 'Inés Valcárcel', 'Don Aurelio', 'Mercedes Ortiz', 'Simón Rey', 'Clara Beltrán', 'Tomás Prado', 'Remedios Santacruz']
const NOTES = [['Dice que no oyó el teléfono.'], [], ['Guantes', 'Salió a las 3:05'], [], ['Dormía en casa'], [], ['Tenía llave'], [], [], ['Miente sobre la hora']]
const PEOPLE = NAMES.map((name, i) => ({ id: `c${i}`, name, imageUrl: `img/sospechoso-${i + 1}.jpg` }))
const BOARD = {
  generalNotes: [{ id: 'g1', text: 'El reloj del andén se paró a las 3:10.' }, { id: 'g2', text: 'Preguntar quién tenía llave de la cabina.' }],
  characterNotes: PEOPLE.map((p, i) => ({ characterId: p.id, name: p.name, notes: NOTES[i].map((text, n) => ({ id: `${p.id}n${n}`, text })) })).filter((c) => c.notes.length),
}
const STAGE = { id: 's3', number: 3, title: 'La última llamada', totalStages: 3, isLastStage: true, challenge: { type: 'culpritSelection' }, hints: [] }
const nothing = () => {}
/** The phone asks a server this page does not have: an empty inbox, with no request in the middle of the moment. */
window.fetch = async () => new Response('{"entries":[]}', { headers: { 'Content-Type': 'application/json' } })

/* ---------- The versions: each change has its own switch, so each can be proved alone ---------- */
const TODAY = { cinta: 'hoy', tablero: 'hoy', cambio: 'hoy', salida: 'hoy' }
/** What the LG measured on 2026-12-17: 136 ms typical, 193 worst. */
const FIRST = { cinta: 'ligera', tablero: 'ligero', cambio: 'tarde', salida: 'hoy' }
const LIGHT = { cinta: 'ligera', tablero: 'ligero', cambio: 'pasos', salida: 'ligera' }
const CASES = [
  { id: 'hoy', name: 'Como hoy', look: TODAY },
  { id: 'primero', name: 'Ligero anterior', look: FIRST },
  { id: 'pasos', name: '+ cambio por pasos', look: { ...LIGHT, salida: 'hoy' } },
  { id: 'salida', name: '+ salida ligera', look: { ...FIRST, salida: 'ligera' } },
  { id: 'todo', name: 'Ligero nuevo', look: LIGHT },
]
/** Past this the suspects go up anyway: the strips start to leave at 2860 ms. */
const SWAP_LATEST_MS = 2300
/**
 * "¿Quién fue?" lands at about 1360 ms and stays still until 2860 ms: the suspects go up in between. It waits for the
 * strip and the dark to have really finished on screen, since a busy TV draws them later than the clock says.
 */
async function landed() {
  const start = performance.now()
  await wait(1100)
  const parts = ['.moment__hero', '.moment__dim'].flatMap((s) => document.querySelector(s)?.getAnimations() ?? [])
  await Promise.race([Promise.all(parts.map((a) => a.finished)), wait(Math.max(0, SWAP_LATEST_MS - (performance.now() - start)))])
  await wait(60)
}

/* ---------- Measuring: a fresh page for every run, since a game sees this moment once and cold ---------- */
const LAPS = 3
const KEY = 'acusacion-ligera-2'
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) } catch { return null } }
const job = read()
/** The first run only warms up (files still coming from the Mac) and is not counted. */
const ORDER = ['hoy', ...Array.from({ length: LAPS }, (_, lap) => CASES.map((_, i) => CASES[(i + lap * 2) % CASES.length].id)).flat()]
const measuring = job && job.runs.length < ORDER.length ? CASES.find((c) => c.id === ORDER[job.runs.length]) : null

/** The strips flying in, "¿Quién fue?" standing still, and the way out. A freeze in the middle one stops nothing on screen. */
function phaseOf(before) {
  const [hero, strip] = ['.moment__hero', '.moment__strip'].map((q) => document.querySelector(q)?.getAnimations() ?? [])
  if (before === 'entrada') return hero.length && hero.every((a) => a.playState === 'finished') ? 'quieta' : before
  return before === 'quieta' && strip.some((a) => a.playState === 'running') ? 'salida' : before
}

/** The app's own recorder, plus the longest freeze in each part. */
function record(onEnd) {
  listen(() => {
    const recorder = new PerfRecorder()
    const start = performance.now()
    const end = recorder.begin('accusation', start)
    const parts = { entrada: 0, quieta: 0, salida: 0 }
    let on = true, last = start, phase = 'entrada'
    const step = (now) => { parts[phase] = Math.max(parts[phase], now - last); last = now }
    const tick = () => { if (!on) return; const now = performance.now(); recorder.frame(now); step(now); phase = phaseOf(phase); requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
    return () => {
      if (!on) return
      on = false
      const now = performance.now()
      step(now); end(now); listen(null)
      const { freeze, lost } = recorder.figures().spans.accusation
      onEnd({ freeze, lost, parts })
    }
  })
}

/** Back on a remote: LG and Samsung send it as a bare key code. */
const isBack = (e) => ['Escape', 'Backspace', 'GoBack', 'BrowserBack'].includes(e.key) || [461, 10009].includes(e.keyCode)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Lets the TV draw what it was just given before it gets more: two frames, and a breath. */
const breathe = async () => {
  for (let i = 0; i < 2; i++) await Promise.race([new Promise((r) => requestAnimationFrame(r)), wait(200)])
  await wait(40)
}

function App() {
  useRemote()
  const [count, setCount] = useState(job?.count ?? 6)
  const [look, setLook] = useState(measuring?.look ?? LIGHT)
  const [shake, setShake] = useState(job?.shake ?? true)
  const [view, setView] = useState('board')
  const [moment, setMoment] = useState(0)
  // The board goes up in steps: how many suspects are painted so far, or null when there is nothing to wait for.
  const [painted, setPainted] = useState(null)
  const [stage, setStage] = useState(STAGE)
  const [results, setResults] = useState(job && !measuring ? job : null)
  const compact = useMediaQuery('(max-width: 899px)')
  const playButton = useRef(null)
  const busy = useRef(false)
  const people = PEOPLE.slice(0, count)
  const ids = new Set(people.map((p) => p.id))
  const [columns, setColumns] = useState([])
  useEffect(() => setColumns(buildColumns(PEOPLE.slice(0, count), { ...BOARD, characterNotes: BOARD.characterNotes.filter((c) => Number(c.characterId.slice(1)) < count) })), [count])

  useEffect(() => { Object.assign(document.body.dataset, look, { sacudida: shake ? 'si' : 'no' }) }, [look, shake])

  const goUp = useCallback(async () => {
    // 1. The suspects' board, not shown: only React's share of the work.
    setPainted(-1); setView('accusation'); await breathe()
    // 2. Shown with its prints still blank: the layout and the names' sizes.
    setPainted(0); await breathe()
    // 3. The prints, two at a time.
    for (let n = 2; n < count + 2; n += 2) { setPainted(n); await breathe() }
    // 4. The corkboard goes.
    setPainted(null); await breathe()
  }, [count])
  const start = useCallback(async (how) => {
    if (busy.current) return
    busy.current = true
    flushSync(() => { setPainted(null); setView('board') })
    if (how.cambio === 'tarde') void loadCell()
    await wait(600)
    setMoment((n) => n + 1)
    // Today the suspects replace the corkboard in the same update that starts the moment.
    if (how.cambio === 'hoy') setView('accusation')
    else if (how.cambio === 'tarde' && how.salida === 'hoy') void landed().then(() => setView('accusation'))
    // The app reads the game's state again when the accusation starts, and redraws the wall with it.
    setTimeout(() => setStage({ ...STAGE }), 180)
  }, [])
  const covered = useCallback(() => (look.cambio === 'pasos' ? goUp() : (setView('accusation'), breathe())), [look, goUp])
  const over = useCallback(() => { busy.current = false; setMoment(0); setTimeout(() => void loadCell(), 1000); playButton.current?.focus({ preventScroll: true }) }, [])

  useEffect(() => {
    if (!measuring) { if (!job) playButton.current?.focus({ preventScroll: true }); return }
    let canceled = false
    const stop = (e) => { if (isBack(e)) { e.preventDefault(); canceled = true; sessionStorage.removeItem(KEY); location.reload() } }
    addEventListener('keydown', stop, true)
    record((run) => {
      if (canceled) return
      sessionStorage.setItem(KEY, JSON.stringify({ ...job, runs: [...job.runs, { id: measuring.id, ...run }] }))
      setTimeout(() => { if (!canceled) location.reload() }, 250)
    })
    void Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(nothing))]).then(() => (sound.unlock(), wait(1500))).then(() => start(measuring.look))
    return () => removeEventListener('keydown', stop, true)
  }, [start])

  // Nothing on the remote interrupts the moment.
  useEffect(() => {
    if (!moment || measuring) return
    const block = (e) => { if (!(e.metaKey || e.ctrlKey || e.altKey)) { e.preventDefault(); e.stopImmediatePropagation() } }
    const types = ['keydown', 'pointerdown', 'mousedown', 'click']
    types.forEach((type) => addEventListener(type, block, true))
    return () => types.forEach((type) => removeEventListener(type, block, true))
  }, [moment])

  const version = look === TODAY ? 'hoy' : 'ligero'
  const measure = () => { sessionStorage.setItem(KEY, JSON.stringify({ count, shake, runs: [] })); location.reload() }
  const closeResults = () => { sessionStorage.removeItem(KEY); setResults(null); setTimeout(() => playButton.current?.focus()) }

  return (
    <>
      <div className="mk" role="toolbar" aria-label="Controles de la maqueta" inert={Boolean(measuring)}>
        <button type="button" aria-pressed={version === 'hoy'} onClick={() => setLook(TODAY)}>Hoy</button>
        <button type="button" aria-pressed={version === 'ligero'} onClick={() => setLook(LIGHT)}>Ligero</button>
        <span className="mk-gap" />
        <button ref={playButton} type="button" className="mk-play" onClick={() => { sound.unlock(); void start(look) }}>Empezar la acusación</button>
        <span className="mk-gap" />
        <button type="button" onClick={() => setShake(!shake)}>Sacudida: {shake ? 'sí' : 'no'}</button>
        <button type="button" onClick={() => { setCount(count === 6 ? 10 : 6); setView('board') }}>Sospechosos: {count}</button>
        <button type="button" onClick={measure}>Medir</button>
        <span className="mk-version">Versión 2</span>
      </div>
      <div className="display">
        <StageBand stage={stage} stageFailed={false} stream="open" detectives={4} />
        <div className="display__body" data-view={view}>
          <main className="display__main">
            <ViewNav views={viewsFor(view === 'accusation')} view={view} onSelect={setView} legend={false} />
            <section className="display__panel" data-pintados={painted ?? undefined} role="tabpanel" id={`view-panel-${view}`} aria-labelledby={`view-tab-${view}`}>
              {(view === 'board' || painted !== null) && <Desk columns={columns.filter((c) => ids.has(c.id))} general={BOARD.generalNotes} compact={compact} status="ready" liveSignal={0} onRetry={nothing} />}
              {view === 'accusation' && <AccusationView characters={people} status="ready" accused={[]} attemptsLeft={3} outcome={null} tape="fresh" onRetry={nothing} />}
            </section>
          </main>
          <aside className="display__dock">
            <PhoneDevice investigationId="mockup" characters={people} signal={{ count: 0, type: null }} hints={[]} suspended={moment > 0} compact={compact} views={viewsFor(false)} />
          </aside>
        </div>
        {moment > 0 && (look.cambio === 'pasos' || look.salida === 'ligera'
          ? <LightAccusation key={moment} shake={shake} attemptsLeft={3} apart={look.salida === 'ligera'} onCovered={covered} onDone={over} />
          : createElement(TapeMoment, { key: moment, kind: 'accusation', attemptsLeft: 3, onDone: over }))}
      </div>
      {measuring && <p className="mk-note" role="status">Midiendo {job.runs.length + 1} de {ORDER.length} · Atrás: cancelar</p>}
      {results && <Results {...results} onClose={closeResults} />}
    </>
  )
}

const mid = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]

const Ms = ({ n }) => <td className={n > 100 ? 'is-over' : undefined}>{Math.round(n)}</td>

function Results({ runs, count, shake, onClose }) {
  const close = useRef(null)
  useEffect(() => close.current?.focus(), [])
  return (
    <div className="mk-results" role="dialog" aria-modal="true" aria-labelledby="mk-title" data-remote-scope onKeyDown={(e) => { if (isBack(e)) { e.preventDefault(); onClose() } }}>
      <h2 id="mk-title">Resultado</h2>
      <p>Chrome {navigator.userAgent.match(/Chrome\/(\d+)/)?.[1] ?? '?'} · {innerWidth}×{innerHeight} a {devicePixelRatio}x · {count} sospechosos · sacudida: {shake ? 'sí' : 'no'}. Parón más largo en ms (meta: 100). «Entran», «Quieta» y «Salen» son el peor parón de cada parte: con la cinta quieta no se nota. Cada vez, con la página recién cargada.</p>
      <table>
        <thead><tr><th>Versión</th><th>Veces</th><th>Típico</th><th>Peor</th><th>Entran</th><th>Quieta</th><th>Salen</th><th>Perdido</th></tr></thead>
        <tbody>
          {CASES.map((c) => {
            const mine = runs.slice(1).filter((r) => r.id === c.id)
            return <tr key={c.id}><td>{c.name}</td><td>{mine.length}</td><Ms n={mid(mine.map((r) => r.freeze))} /><Ms n={Math.max(...mine.map((r) => r.freeze))} />{['entrada', 'quieta', 'salida'].map((part) => <Ms key={part} n={Math.max(...mine.map((r) => r.parts[part]))} />)}<td>{Math.round(mid(mine.map((r) => r.lost)) * 100)}%</td></tr>
          })}
        </tbody>
      </table>
      <button ref={close} type="button" onClick={onClose}>Cerrar</button>
    </div>
  )
}

sound.preload()
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <App />
  </QueryClientProvider>,
)
