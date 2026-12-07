import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoardNote } from '../api/client'
import { changedColumns, pageOfColumn, pagesOf, shrink, type Column } from './displayModel'

const TILTS = [-2, 1.5, -1, 2, 0.5, -1.5]
const SLIP_TILTS = [-1.2, 0.8, -0.5, 1.1, -0.9]
const PAGE_MS = 12_000
const CHANGED_MS = 5_000
const LONG_NOTE = 120

/** `tight`: even the smallest size and one character per page overflow, so long notes are clamped. */
type Fit = { scale: number; perPage: number; tight: boolean; key: string }

function overflowing(el: Element | null): boolean {
  return el !== null && (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1)
}

function Photo({ column }: { column: Column }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  if (!column.imageUrl || failed) {
    return (
      // The words are drawn from data-label (CSS) so they are not part of the button's visible text:
      // its aria-label ("Ver las notas de …") must contain every word a sighted user reads on it.
      <span className="polaroid__photo polaroid__photo--missing" aria-hidden="true" data-label={t('display.board.photoMissing')} />
    )
  }
  return <img className="polaroid__photo" src={column.imageUrl} alt="" onError={() => setFailed(true)} />
}

function Slip({ note, index, fresh }: { note: BoardNote; index: number; fresh: boolean }) {
  const long = note.text.length > LONG_NOTE
  return (
    <li
      className={`slip${long ? ' slip--long' : ''}${fresh ? ' is-new' : ''}`}
      style={{ '--slip-tilt': `${SLIP_TILTS[index % SLIP_TILTS.length]}deg` } as CSSProperties}
    >
      {note.text}
    </li>
  )
}

/**
 * The evidence board: every character is a column (pinned photo, name, that character's notes
 * underneath) in a fixed order. It scales type, then pages by characters, so nothing ever scrolls
 * on a TV. A character whose notes change is brought into view; the controller can open one.
 */
export function CharacterBoard({
  columns,
  general,
  compact,
  status,
  onRetry,
}: {
  columns: Column[]
  general: BoardNote[]
  /** Phone-size screens: no fitting or paging, the board scrolls. */
  compact: boolean
  /** Until the board and characters are both read, nothing is announced as new and no "empty" is claimed. */
  status: 'loading' | 'error' | 'ready'
  onRetry: () => void
}) {
  const { t } = useTranslation()
  const wall = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState('')
  const [page, setPage] = useState(0)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [changed, setChanged] = useState<string[]>([])
  const [freshNotes, setFreshNotes] = useState<Set<string>>(new Set())
  const opener = useRef<HTMLElement | null>(null)
  const previous = useRef<{ columns: Column[]; general: BoardNote[] } | null>(null)

  const signature = useMemo(
    () => `${columns.length}|${columns.map((c) => c.id + c.notes.map((n) => n.id + n.text).join(',')).join(';')}|${general.map((n) => n.id + n.text).join(',')}`,
    [columns, general],
  )
  const key = `${signature}|${size}|${compact}`
  const fresh0 = (): Fit => ({ scale: 1, perPage: Math.max(1, columns.length), tight: false, key })
  const [fit, setFit] = useState<Fit>(fresh0)
  // New data or a new size: start again from full size and full page, then shrink until it fits.
  if (fit.key !== key) setFit(fresh0())

  useEffect(() => {
    const el = wall.current
    if (!el) return
    const observer = new ResizeObserver(() => setSize(`${Math.round(el.clientWidth)}x${Math.round(el.clientHeight)}`))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const perPage = compact ? Math.max(1, columns.length) : fit.perPage
  const pages = pagesOf(columns, perPage)
  // A character whose notes just changed is pinned into view; the page is derived from the page size
  // the fit settled on, so it stays right when a new note changes how many columns fit.
  const pinned = changed.find((id) => columns.some((c) => c.id === id))
  const safePage = pinned ? pageOfColumn(columns, perPage, pinned) : Math.min(page, pages.length - 1)
  const visible = pages[safePage]

  // Overflow check after every layout: one step smaller until it fits (never below the readable scale).
  useLayoutEffect(() => {
    if (compact || status !== 'ready' || fit.key !== key) return
    const el = wall.current
    if (!el) return
    // Measure the layout, not the show: tilts and the slip-drop animation must not count as overflow.
    // The attribute is set and removed within this layout effect, so it never paints.
    el.setAttribute('data-measuring', '')
    const over = overflowing(el) || [...el.querySelectorAll('[data-fit]')].some(overflowing)
    el.removeAttribute('data-measuring')
    if (!over) return
    const next = shrink(fit)
    // Measure-then-adjust has to happen in a layout effect: it settles before the browser paints.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (next) setFit({ ...next, tight: false, key })
    else if (!fit.tight) setFit({ ...fit, tight: true })
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [compact, status, fit, key, safePage])

  // Brief highlight of what just changed, and a slip that drops in. The first complete read is only a
  // baseline: loading the board must never look like a flood of new notes.
  useEffect(() => {
    if (status !== 'ready') return
    const before = previous.current
    previous.current = { columns, general }
    if (!before) return
    const ids = changedColumns(before.columns, columns)
    const known = new Set([...before.columns.flatMap((c) => c.notes.map((n) => n.id)), ...before.general.map((n) => n.id)])
    const added = [...columns.flatMap((c) => c.notes), ...general].filter((n) => !known.has(n.id)).map((n) => n.id)
    const addedIn = columns.filter((c) => c.notes.some((n) => added.includes(n.id))).map((c) => c.id)
    const touched = [...new Set([...ids, ...addedIn])]
    if (touched.length === 0 && added.length === 0) return
    setChanged(touched)
    setFreshNotes(new Set(added))
  }, [status, columns, general])

  // Its own timer, so later data changes cannot cancel the clean-up and leave a character pinned.
  useEffect(() => {
    if (changed.length === 0 && freshNotes.size === 0) return
    const timer = setTimeout(() => {
      setChanged([])
      setFreshNotes(new Set())
    }, CHANGED_MS)
    return () => clearTimeout(timer)
  }, [changed, freshNotes])

  // Auto-page when everything does not fit at once; paused while a character is open.
  useEffect(() => {
    if (compact || pages.length < 2 || focusId) return
    const timer = setInterval(() => setPage((p) => (p + 1) % pages.length), PAGE_MS)
    return () => clearInterval(timer)
  }, [compact, pages.length, focusId])

  const focused = columns.find((c) => c.id === focusId)
  const open = (column: Column, el: HTMLElement) => {
    opener.current = el
    setFocusId(column.id)
  }
  const close = () => setFocusId(null)
  // Give focus back to the photo that was open, once the board is no longer inert.
  const wasOpen = useRef(false)
  useEffect(() => {
    if (focusId === null && wasOpen.current) opener.current?.focus()
    wasOpen.current = focusId !== null
  }, [focusId])

  const turnPage = (step: number) => {
    setChanged([])
    setPage(() => (pages.length + safePage + step) % pages.length)
  }

  const onColumnsKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button.polaroid')]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus()
    } else if (at >= 0 && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault()
      const step = event.key === 'ArrowRight' ? 1 : -1
      const next = buttons[at + step]
      if (next) next.focus()
      else if (pages.length > 1) turnPage(step)
    }
  }

  const first = pages.slice(0, safePage).reduce((n, p) => n + p.length, 0)
  const style = { '--board-scale': compact ? 1 : fit.scale, '--cols': Math.max(1, visible.length) } as CSSProperties

  return (
    <div
      className={`wall${compact ? ' wall--compact' : ''}`}
      ref={wall}
      style={style}
      data-tight={fit.tight || undefined}
      role="region"
      aria-label={t('display.board.region')}
    >
      <div className="wall__inner" inert={focused ? true : undefined}>
        <section className="sheet" data-fit aria-labelledby="sheet-title">
          <h2 className="sheet__title" id="sheet-title">
            {t('display.board.general')}
          </h2>
          {general.length === 0 ? (
            <p className="sheet__empty">{status === 'loading' ? t('display.board.loading') : t('display.board.generalEmpty')}</p>
          ) : (
            <ul className="sheet__list">
              {general.map((n) => (
                <li key={n.id} className={freshNotes.has(n.id) ? 'is-new' : undefined}>
                  {n.text}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="wall__cols-wrap">
          {status === 'loading' ? (
            <p className="wall__empty" role="status">
              {t('display.board.loading')}
            </p>
          ) : status === 'error' ? (
            <div className="wall__empty" role="alert">
              <p>{t('display.board.error')}</p>
              <button type="button" className="btn btn--secondary" onClick={onRetry}>
                {t('display.board.retry')}
              </button>
            </div>
          ) : columns.length === 0 ? (
            <p className="wall__empty">
              <strong>{t('display.board.emptyTitle')}</strong> {t('display.board.emptyText')}
            </p>
          ) : (
            <ul className="wall-cols" key={safePage} data-fit onKeyDown={onColumnsKey}>
              {visible.map((c, i) => {
                const index = columns.indexOf(c)
                return (
                  <li
                    key={c.id}
                    className={`wall-col${changed.includes(c.id) ? ' is-changed' : ''}`}
                    style={{ '--tilt': `${TILTS[index % TILTS.length]}deg` } as CSSProperties}
                  >
                    <button
                      type="button"
                      className="polaroid"
                      data-view-entry={i === 0 ? '' : undefined}
                      aria-label={t('display.board.open', { name: c.name })}
                      onClick={(e) => open(c, e.currentTarget)}
                    >
                      <span className="polaroid__pin" aria-hidden="true" />
                      <Photo column={c} />
                      <span className="polaroid__name">{c.name}</span>
                    </button>
                    {c.notes.length > 0 && (
                      <ul className="slips" aria-label={t('display.board.opened', { name: c.name })}>
                        {c.notes.map((n, k) => (
                          <Slip key={n.id} note={n} index={k + index} fresh={freshNotes.has(n.id)} />
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
      {pages.length > 1 && !compact && status === 'ready' && (
        <p className="wall__pager" role="status" aria-live="polite">
          {t('display.board.page', { from: first + 1, to: first + visible.length, total: columns.length })}
        </p>
      )}

      {focused && <FocusedCharacter column={focused} onBack={close} />}
    </div>
  )
}

/** One character at full size, for dense boards. Back (or Escape) returns to the board. */
function FocusedCharacter({ column, onBack }: { column: Column; onBack: () => void }) {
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
    <div className="focus" role="dialog" aria-modal="true" aria-label={t('display.board.opened', { name: column.name })}>
      <div className="focus__card">
        <div className="polaroid polaroid--static">
          <span className="polaroid__pin" aria-hidden="true" />
          <Photo column={column} />
          <span className="polaroid__name">{column.name}</span>
        </div>
        <div className="focus__notes">
          {column.notes.length === 0 ? (
            <p className="focus__empty">{t('display.board.noNotes')}</p>
          ) : (
            <ul className="focus__list">
              {column.notes.map((n) => (
                <li className="slip slip--focus" key={n.id}>
                  {n.text}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button ref={back} type="button" className="btn btn--primary focus__back" onClick={onBack}>
          {t('display.board.back')}
        </button>
      </div>
    </div>
  )
}
