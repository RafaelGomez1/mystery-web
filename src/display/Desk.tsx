import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoardNote } from '../api/client'
import type { Column } from './displayModel'
import { assignSlots, layoutDesk, type Island } from './deskLayout'
import { IconButton } from '../components/IconButton'
import { IconBack } from '../components/Icons'
import { PolaroidName, Tack } from '../components/Polaroid'
import { DeskFxContext, fxNow, useDeskFx, type DeskFx } from './deskFx'
import { DeskTools, Wastebasket } from './DeskTools'
import { FocusRing } from './FocusRing'
import { Ink, type InkMode } from './Ink'
import { cleanUp, cues, rewritePostIt, stickPostIt, throwPostIt } from './noteMotion'
import { Notebook } from './Notebook'
import { beginSpan } from './perf'
import { GENERAL, toMap, type Job, type Phase, type Timing } from './noteStage'
import { sound } from './sound'
import { useMediaQuery } from './useMediaQuery'
import { useNoteStage } from './useNoteStage'

/** Shown until the board has been measured (and in tests, where nothing has a size). */
const FALLBACK_REM = { w: 32, h: 26 }

type Size = { w: number; h: number }

function useRemSize(ref: React.RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>(FALLBACK_REM)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      if (!el.clientWidth || !el.clientHeight) return
      const next = { w: el.clientWidth / root, h: el.clientHeight / root }
      setSize((old) => (Math.abs(old.w - next.w) < 0.05 && Math.abs(old.h - next.h) < 0.05 ? old : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** The note's own starting size: short notes are written big, long ones start smaller. */
function noteFont(text: string): number {
  const n = text.length
  return n <= 40 ? 1.15 : n <= 80 ? 1 : n <= 140 ? 0.9 : 0.8
}

const NOTE_FLOOR_REM = 0.75 // 12px at the default root size: the project minimum
const NOTE_STEP_REM = 0.05

/**
 * Fits a note's text to its box the way a whiteboard sticky does: shrink the type until no word is wider than a
 * line and the text fits the height, breaking a word only when it is longer than a whole line at the smallest size,
 * and clamping with an ellipsis if even that is too tall (the focused view holds the full text). Measured in the
 * browser, so it follows the real width and the root size.
 */
function useFitFont(ref: RefObject<HTMLElement | null>, text: string, maxRem: number) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const maxPx = maxRem * root
      let size = noteFont(text)
      el.style.overflowWrap = 'normal'
      el.style.maxHeight = ''
      el.style.display = ''
      el.style.setProperty('-webkit-line-clamp', '')
      const wide = () => el.scrollWidth > el.clientWidth + 1
      const tall = () => el.scrollHeight > maxPx + 1
      el.style.fontSize = `${size}rem`
      while (size > NOTE_FLOOR_REM && (wide() || tall())) {
        size = Math.max(NOTE_FLOOR_REM, Math.round((size - NOTE_STEP_REM) * 100) / 100)
        el.style.fontSize = `${size}rem`
      }
      // A single word longer than the line still has to break somewhere.
      el.style.overflowWrap = ''
      if (tall()) {
        const line = parseFloat(getComputedStyle(el).lineHeight) || size * root * 1.1
        el.style.display = '-webkit-box'
        el.style.setProperty('-webkit-box-orient', 'vertical')
        el.style.setProperty('-webkit-line-clamp', String(Math.max(1, Math.floor(maxPx / line))))
        el.style.overflow = 'hidden'
      } else el.style.overflow = ''
    }
    fit()
    // Only a change of width re-fits: fitting itself changes the height and must not start a loop.
    let width = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return
      width = el.clientWidth
      fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, text, maxRem])
}

function Photo({ column }: { column: Column }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  if (!column.imageUrl || failed) {
    // The words come from data-label (CSS) so the polaroid button's aria-label holds every word a person sees on it.
    return <span className="polaroid__photo dk-photo dk-photo--missing" aria-hidden="true" data-label={t('display.board.photoMissing')} />
  }
  return (
    <span className="polaroid__photo">
      <img className="dk-photo" src={column.imageUrl} alt="" width={400} height={400} decoding="async" onError={() => setFailed(true)} />
    </span>
  )
}

/** Schedules a job's sounds; the timers are added to `pending` so the desk can stop them when it goes away. */
function playJob(job: Job, timing: Timing, pending: Set<number>) {
  const phase: Phase = { kind: job.kind, ...timing }
  for (const c of cues(phase, job.owner === GENERAL)) {
    const id = window.setTimeout(() => {
      pending.delete(id)
      sound.play(c.cue, c.seconds)
    }, c.at)
    pending.add(id)
  }
}

/** Seeds a note's creases from its id: the same note always crumples the same way. */
function seedOf(id: string): number {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973
  return h + 1
}

/**
 * The desk: a charcoal board with every character pinned to it in a loose scatter and one post-it per note,
 * the notebook of general notes beside it, a wastebasket in the corner. Notes are written, rewritten and
 * thrown away as the Lead changes them; a reload, a reconnect or a replay places everything at once.
 */
export function Desk({
  columns,
  general,
  compact,
  finished = false,
  status,
  liveSignal,
  onRetry,
  onFocusChange,
}: {
  columns: Column[]
  general: BoardNote[]
  compact: boolean
  /** The case is over: nobody will add a note any more. */
  finished?: boolean
  status: 'loading' | 'error' | 'ready'
  /** Bumped for each live board event: only a change that follows one is played. */
  liveSignal: number
  onRetry: () => void
  /** A character's detail is open: the wall gives it the whole width (notebook and phone step aside). */
  onFocusChange?: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const board = useRef<HTMLDivElement>(null)
  const size = useRemSize(board)
  const [focusId, setFocusId] = useState<string | null>(null)
  const closeFocus = useCallback(() => setFocusId(null), [])
  const [heard, setHeard] = useState('')
  const opener = useRef<HTMLElement | null>(null)

  const source = useMemo(() => toMap(columns, general), [columns, general])
  const layer = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const bin = useRef<HTMLDivElement>(null)
  const marker = useRef<HTMLDivElement>(null)
  const pencil = useRef<HTMLDivElement>(null)
  const eraser = useRef<HTMLDivElement>(null)
  const fx = useMemo<DeskFx>(() => ({ layer, canvas, bin, marker, pencil, eraser }), [])
  const [sounds] = useState(() => new Set<number>())
  useEffect(
    () => () => {
      for (const id of sounds) clearTimeout(id)
      sounds.clear()
    },
    [sounds],
  )
  const onJob = useCallback(
    (job: Job, timing: Timing) => {
      playJob(job, timing, sounds)
      const owner = job.owner === GENERAL ? t('display.notebook.title') : (columns.find((c) => c.id === job.owner)?.name ?? '')
      setHeard(t(`display.desk.${job.kind}`, { who: owner, text: job.note.text }))
    },
    [columns, sounds, t],
  )
  const staged = useNoteStage({ ready: status === 'ready', source, liveSignal, reduced, onJob })
  const shown = useMemo(() => columns.map((c) => ({ ...c, notes: staged.notes[c.id] ?? c.notes })), [columns, staged.notes])

  // Slots are remembered: a note keeps its place while others come and go.
  const [slots, setSlots] = useState<Map<string, number>>(new Map())
  const islands: Island[] = useMemo(() => shown.map((c) => ({ id: c.id, noteIds: c.notes.map((n) => n.id) })), [shown])
  const nextSlots = useMemo(() => assignSlots(slots, islands), [slots, islands])
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (nextSlots.size !== slots.size || [...nextSlots].some(([id, slot]) => slots.get(id) !== slot)) setSlots(nextSlots)
  }, [nextSlots, slots])
  /* eslint-enable react-hooks/set-state-in-effect */

  const layout = useMemo(() => layoutDesk(size.w, size.h, islands, nextSlots), [size, islands, nextSlots])
  const placed = new Map(layout.islands.map((i) => [i.id, i]))

  const focused = shown.find((c) => c.id === focusId)
  const isFocused = focused !== undefined
  useEffect(() => {
    onFocusChange?.(isFocused)
    return () => onFocusChange?.(false)
  }, [isFocused, onFocusChange])
  const open = (column: Column, el: HTMLElement) => {
    opener.current = el
    setFocusId(column.id)
  }
  const wasOpen = useRef(false)
  useEffect(() => {
    if (focusId === null && wasOpen.current) opener.current?.focus()
    wasOpen.current = focusId !== null
  }, [focusId])

  return (
    <DeskFxContext value={fx}>
    <div className={`dk-desk${compact ? ' dk-desk--compact' : ''}`}>
      <div className="dk-boardwrap">
        <div className="dk-board" ref={board} role="region" aria-label={t('display.board.region')} inert={focused ? true : undefined}>
          {status === 'loading' ? (
            <p className="dk-board__msg" role="status">
              {t('display.board.loading')}
            </p>
          ) : status === 'error' ? (
            <div className="dk-board__msg" role="alert">
              <p>{t('display.board.error')}</p>
              <button type="button" className="btn btn--secondary" onClick={onRetry}>
                {t('display.board.retry')}
              </button>
            </div>
          ) : columns.length === 0 ? (
            <p className="dk-board__msg">
              <strong>{t('display.board.emptyTitle')}</strong> {t('display.board.emptyText')}
            </p>
          ) : (
            <ul className="dk-islands">
              {shown.map((c) => {
                const spot = placed.get(c.id)
                if (!spot) return null
                const notes = new Map(spot.notes.map((n) => [n.id, n]))
                return (
                  <li key={c.id} className="dk-island">
                    <button
                      type="button"
                      className="polaroid dk-polaroid"
                      data-id={c.id}
                      aria-label={t('display.board.open', { name: c.name })}
                      style={
                        {
                          left: `${spot.x}rem`,
                          top: `${spot.y}rem`,
                          width: `${spot.pw}rem`,
                          '--tilt': `${spot.tilt}deg`,
                        } as CSSProperties
                      }
                      onClick={(e) => open(c, e.currentTarget)}
                    >
                      <Photo column={c} />
                      <PolaroidName className="polaroid__name" name={c.name} />
                      <Tack />
                    </button>
                    {c.notes.length > 0 && (
                      <ul className="dk-notes" aria-label={t('display.board.opened', { name: c.name })}>
                        {c.notes.map((n) => {
                          const at = notes.get(n.id)
                          return at ? (
                            <PostIt
                              key={n.id}
                              note={n}
                              boxRem={spot.nw}
                              phase={staged.phases[n.id]}
                              reduced={reduced}
                              style={{
                                left: `${at.x}rem`,
                                top: `${at.y}rem`,
                                width: `${spot.nw}rem`,
                                zIndex: at.z,
                                '--rot': `${at.rot}deg`,
                              }}
                            />
                          ) : null
                        })}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        <FocusRing board={board} spots={layout.islands} />
        <canvas className="dk-paperfx" ref={canvas} aria-hidden="true" />
        <div className="dk-fx" ref={layer} aria-hidden="true" />
        <Wastebasket binRef={bin} label={t('display.desk.bin')} />
        {focused && <Focused column={focused} finished={finished} onBack={closeFocus} />}
      </div>
      <Notebook notes={staged.notes[GENERAL] ?? general} phases={staged.phases} status={status} reduced={reduced} />
      <p className="sr-only" role="status" aria-live="polite">
        {heard}
      </p>
      <DeskTools marker={marker} pencil={pencil} eraser={eraser} />
    </div>
    </DeskFxContext>
  )
}

const POSTIT_SPAN = { add: 'postitAdd', edit: 'postitEdit', remove: 'postitRemove' } as const

function PostIt({
  note,
  phase,
  reduced,
  style,
  boxRem,
}: {
  note: BoardNote
  phase?: Phase
  reduced: boolean
  style: Record<string, string | number>
  /** Width of the note in rem. */
  boxRem: number
}) {
  const root = useRef<HTMLLIElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const fx = useDeskFx()
  // An edit switches from the old words to the new ones half way through: remembered for the phase it belongs to.
  const [rewritten, setRewritten] = useState<Phase | null>(null)
  const active = phase && !reduced ? phase : undefined
  // The sheet is 5:4 (the layout counts on 0.8 of its width) less the glue strip and margins.
  useFitFont(text, note.text, Math.max(1.5, boxRem * 0.8 - 1.5))

  useLayoutEffect(() => {
    const el = root.current
    if (!active || !el) return
    const ctrl = new AbortController()
    const tools = fxNow(fx)
    const end = beginSpan(POSTIT_SPAN[active.kind])
    if (active.kind === 'add') void stickPostIt(el, active, tools, ctrl.signal)
    else if (active.kind === 'edit') void rewritePostIt(el, active, tools, () => setRewritten(active), ctrl.signal)
    else void throwPostIt(el, active, tools, seedOf(note.id), ctrl.signal)
    return () => {
      ctrl.abort()
      cleanUp(el, tools)
      end()
    }
  }, [active, fx, note.id])

  const newWords = active?.kind === 'edit' && rewritten === active
  const mode: InkMode = !active ? 'plain' : active.kind === 'add' || newWords ? 'unwritten' : active.kind === 'edit' ? 'struck' : 'letters'
  const words = active?.kind === 'edit' && !newWords ? (active.oldText ?? note.text) : note.text
  return (
    <li
      ref={root}
      className={`dk-note${phase ? ` is-${phase.kind}` : ''}`}
      style={{ ...style, '--ms': `${phase?.ms ?? 0}ms`, '--scribble': `${phase?.eraseMs ?? 0}ms` } as CSSProperties}
    >
      <span className="dk-note__shadow" aria-hidden="true" />
      <div className="dk-note__paper">
        <div className="dk-note__text" ref={text}>
          <Ink text={words} spoken={note.text} mode={mode} />
        </div>
        <span className="dk-note__smooth" aria-hidden="true" />
      </div>
    </li>
  )
}

/** One character at full size, over a dimmed desk. Back (or Escape) returns. */
function Focused({ column, finished, onBack }: { column: Column; finished: boolean; onBack: () => void }) {
  const { t } = useTranslation()
  const back = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    back.current?.focus()
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault()
        onBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBack])

  // The arrow back is the only control: Up and Down read through a list longer than the wall.
  const onArrow = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    const el = list.current
    if (!step || !el) return
    e.preventDefault()
    el.scrollTop += step * el.clientHeight * 0.6
  }

  return (
    <div className="dk-focus" role="dialog" aria-modal="true" aria-label={t('display.board.opened', { name: column.name })} onKeyDown={onArrow}>
      <div className="dk-focus__card">
        <div className="polaroid dk-polaroid dk-polaroid--static">
          <Photo column={column} />
          <PolaroidName className="polaroid__name" name={column.name} />
          <Tack />
        </div>
        <div className="dk-focus__notes" ref={list}>
          {column.notes.length === 0 ? (
            <div className="dk-none">
              {/* Where the post-its would hang. */}
              <span className="dk-none__slots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <div>
                <p className="dk-none__title">{t('display.board.noNotes')}</p>
                {!finished && <p className="dk-none__text">{t('display.board.noNotesText', { name: column.name })}</p>}
              </div>
            </div>
          ) : (
            <ul className="dk-focus__list">
              {column.notes.map((n) => (
                <li className="dk-note__paper dk-note__paper--focus" key={n.id}>
                  {n.text}
                </li>
              ))}
            </ul>
          )}
        </div>
        <IconButton
          buttonRef={(el) => {
            back.current = el
          }}
          icon={IconBack}
          variant="primary"
          size={28}
          wrapClassName="dk-focus__back"
          label={t('display.board.back')}
          tip={false}
          onClick={onBack}
        />
      </div>
    </div>
  )
}
