import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoardNote } from '../api/client'
import type { Column } from './displayModel'
import { assignSlots, layoutDesk, type Island } from './deskLayout'
import { IconButton } from '../components/IconButton'
import { IconBack } from '../components/Icons'
import { NoteText, DROP_MS } from './NoteText'
import { Notebook } from './Notebook'
import { GENERAL, toMap, type Job, type Phase } from './noteStage'
import { sound } from './sound'
import { useMediaQuery } from './useMediaQuery'
import { useNoteStage } from './useNoteStage'

/** Shown until the board has been measured (and in tests, where nothing has a size). */
const FALLBACK_REM = { w: 32, h: 26 }
const BIN_MARGIN = 1.1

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
    return <span className="dk-photo dk-photo--missing" aria-hidden="true" data-label={t('display.board.photoMissing')} />
  }
  return <img className="dk-photo" src={column.imageUrl} alt="" width={400} height={500} decoding="async" onError={() => setFailed(true)} />
}

function playJob(job: Job, ms: number) {
  const later = (fraction: number, fn: () => void) => void setTimeout(fn, ms * fraction)
  if (job.kind === 'add') {
    setTimeout(() => sound.play('pen', Math.min(ms * 0.65, Math.max(0.45, job.note.text.length * 0.045))), DROP_MS)
    later(0.9, () => sound.play('pin'))
  } else if (job.kind === 'edit') {
    sound.play('paper')
    later(0.4, () => sound.play('pen', Math.min(ms * 0.5, Math.max(0.45, job.note.text.length * 0.045))))
    later(0.92, () => sound.play('pin'))
  } else {
    later(0.15, () => sound.play('crumple'))
    later(0.55, () => sound.play('toss'))
  }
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
  status,
  liveSignal,
  onRetry,
  onFocusChange,
}: {
  columns: Column[]
  general: BoardNote[]
  compact: boolean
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
  const [heard, setHeard] = useState('')
  const opener = useRef<HTMLElement | null>(null)

  const source = useMemo(() => toMap(columns, general), [columns, general])
  const onJob = useCallback(
    (job: Job, ms: number) => {
      playJob(job, ms)
      const owner = job.owner === GENERAL ? t('display.notebook.title') : (columns.find((c) => c.id === job.owner)?.name ?? '')
      setHeard(t(`display.desk.${job.kind}`, { who: owner, text: job.note.text }))
    },
    [columns, t],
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

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.dk-polaroid')]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
    } else if (at >= 0 && ['ArrowRight', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      buttons[Math.min(buttons.length - 1, at + 1)].focus()
    } else if (at >= 0 && event.key === 'ArrowLeft') {
      event.preventDefault()
      buttons[Math.max(0, at - 1)].focus()
    }
  }

  const binX = size.w - BIN_MARGIN
  const binY = size.h - BIN_MARGIN

  return (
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
            <ul className="dk-islands" onKeyDown={onKey}>
              {shown.map((c, i) => {
                const spot = placed.get(c.id)
                if (!spot) return null
                const notes = new Map(spot.notes.map((n) => [n.id, n]))
                return (
                  <li key={c.id} className="dk-island">
                    <button
                      type="button"
                      className="dk-polaroid"
                      data-view-entry={i === 0 ? '' : undefined}
                      aria-label={t('display.board.open', { name: c.name })}
                      style={
                        {
                          left: `${spot.x}rem`,
                          top: `${spot.y}rem`,
                          width: `${spot.pw}rem`,
                          '--tilt': `${spot.tilt}deg`,
                          '--name-size': `${Math.max(0.85, spot.pw * 0.17)}rem`,
                        } as CSSProperties
                      }
                      onClick={(e) => open(c, e.currentTarget)}
                    >
                      <span className="dk-pin" aria-hidden="true" />
                      <Photo column={c} />
                      <span className="dk-polaroid__name">{c.name}</span>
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
                                '--tx': `${binX - at.x}rem`,
                                '--ty': `${binY - at.y}rem`,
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
        <svg className="dk-bin" viewBox="0 0 64 64" role="img" aria-label={t('display.desk.bin')}>
          <circle cx="32" cy="32" r="29" fill="#141414" stroke="#6b6b6b" strokeWidth="2" />
          <circle cx="32" cy="32" r="23" fill="#050505" stroke="#2a2a2a" strokeWidth="2" />
          <path d="M14 32h36M32 14v36M19 19l26 26M45 19 19 45" stroke="#1d1d1d" strokeWidth="1.5" />
        </svg>
        {focused && <Focused column={focused} onBack={() => setFocusId(null)} />}
      </div>
      <Notebook notes={staged.notes[GENERAL] ?? general} phases={staged.phases} status={status} reduced={reduced} />
      <p className="sr-only" role="status" aria-live="polite">
        {heard}
      </p>
    </div>
  )
}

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
  /** Width of the note in rem: the text may use about as much height. */
  boxRem: number
}) {
  const text = useRef<HTMLDivElement>(null)
  useFitFont(text, note.text, boxRem)
  return (
    <li className={`dk-note${phase ? ` is-${phase.kind}` : ''}`} style={{ ...style, '--ms': `${phase?.ms ?? 0}ms` } as CSSProperties}>
      <div className="dk-note__paper">
        <span className="dk-pin dk-pin--small" aria-hidden="true" />
        <div className="dk-note__text" ref={text}>
          <NoteText key={`${note.id}:${phase?.kind ?? 'idle'}`} text={note.text} phase={phase} reduced={reduced} />
        </div>
      </div>
    </li>
  )
}

/** One character at full size, over a dimmed desk. Back (or Escape) returns. */
function Focused({ column, onBack }: { column: Column; onBack: () => void }) {
  const { t } = useTranslation()
  const back = useRef<HTMLButtonElement>(null)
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

  return (
    <div className="dk-focus" role="dialog" aria-modal="true" aria-label={t('display.board.opened', { name: column.name })}>
      <div className="dk-focus__card">
        <div className="dk-polaroid dk-polaroid--static">
          <span className="dk-pin" aria-hidden="true" />
          <Photo column={column} />
          <span className="dk-polaroid__name">{column.name}</span>
        </div>
        <div className="dk-focus__notes">
          {column.notes.length === 0 ? (
            <p className="dk-focus__empty">{t('display.board.noNotes')}</p>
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
          tipAlign="start"
          onClick={onBack}
        />
      </div>
    </div>
  )
}
