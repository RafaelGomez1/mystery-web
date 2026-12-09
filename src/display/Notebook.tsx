import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { BoardNote } from '../api/client'
import { fxNow, useDeskFx } from './deskFx'
import { Ink, type InkMode } from './Ink'
import { cleanUp, eraseLine, rewriteLine, writeLine } from './noteMotion'
import { pageOfNote, paginate } from './notebookModel'
import { FIXED_MS, type Phase } from './noteStage'

/** Used until the page has been measured (and in tests, where nothing has a size). */
const FALLBACK = { charsPerLine: 24, linesPerPage: 13 }

/**
 * The notebook on the desk: general notes, one paragraph each, in pencil on ruled pages. A new paragraph is written
 * in at the end; an edited one is rubbed out with the eraser and written again; a removed one is rubbed out and the
 * rest slide up.
 * The page turns to wherever the latest change is; older pages stay one press away.
 */
export function Notebook({
  notes,
  phases,
  status,
  reduced,
}: {
  notes: BoardNote[]
  phases: Record<string, Phase>
  status: 'loading' | 'error' | 'ready'
  reduced: boolean
}) {
  const { t } = useTranslation()
  const body = useRef<HTMLDivElement>(null)
  const tray = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(FALLBACK)
  const [wanted, setWanted] = useState(0)

  // Measure the page: how many characters make a line and how many lines make a page.
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    const measure = () => {
      const style = getComputedStyle(el)
      const font = parseFloat(style.fontSize)
      const line = parseFloat(style.lineHeight)
      if (!el.clientWidth || !el.clientHeight || !font || !line) return
      const next = {
        charsPerLine: Math.max(8, Math.floor(el.clientWidth / (font * 0.46))),
        linesPerPage: Math.max(4, Math.floor(el.clientHeight / line) - 1),
      }
      setFit((old) => (old.charsPerLine === next.charsPerLine && old.linesPerPage === next.linesPerPage ? old : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const pages = useMemo(() => paginate(notes, fit.charsPerLine, fit.linesPerPage), [notes, fit])
  const busy = Object.keys(phases).find((id) => notes.some((n) => n.id === id))
  const busyPage = busy ? pageOfNote(pages, busy) : null

  // Follow the pen: while a paragraph is being written or crossed out, show its page.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (busyPage !== null) setWanted(busyPage)
  }, [busyPage])
  /* eslint-enable react-hooks/set-state-in-effect */

  const page = Math.min(wanted, pages.length - 1)
  const turn = (step: number) => setWanted(Math.min(pages.length - 1, Math.max(0, page + step)))

  return (
    <section className="dk-book" aria-labelledby="dk-book-title">
      <div className="dk-book__cover" aria-hidden="true" />
      <svg className="sr-only" aria-hidden="true" focusable="false">
        {/* Graphite: the pencil line is grainy, never a solid fill. */}
        <filter id="dk-graphite" x="-2%" y="-10%" width="104%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -2.4 0 0 0 1.95" result="grain" />
          <feComposite in="SourceGraphic" in2="grain" operator="in" />
        </filter>
      </svg>
      <div className="dk-book__page">
        <h2 className="dk-book__title" id="dk-book-title">
          {t('display.notebook.title')}
        </h2>
        <div className="dk-book__body" ref={body}>
          {notes.length === 0 ? (
            <p className="dk-book__empty">{status === 'loading' ? t('display.board.loading') : t('display.board.generalEmpty')}</p>
          ) : (
            <ul className="dk-book__list">
              {pages[page].map((n) => (
                <Paragraph key={n.id} note={n} phase={phases[n.id]} reduced={reduced} tray={tray} />
              ))}
            </ul>
          )}
        </div>
        <div className="dk-book__tray" ref={tray} aria-hidden="true" />
        {pages.length > 1 && (
          <nav className="dk-book__pager" aria-label={t('display.notebook.pages')}>
            <button type="button" className="dk-book__flip" onClick={() => turn(-1)} disabled={page === 0} aria-label={t('display.notebook.prev')}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <path d="m15 5-7 7 7 7" />
              </svg>
            </button>
            <span className="dk-book__count" role="status" aria-live="polite">
              {t('display.notebook.page', { page: page + 1, total: pages.length })}
            </span>
            <button
              type="button"
              className="dk-book__flip"
              onClick={() => turn(1)}
              disabled={page === pages.length - 1}
              aria-label={t('display.notebook.next')}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <path d="m9 5 7 7-7 7" />
              </svg>
            </button>
          </nav>
        )}
      </div>
    </section>
  )
}

type Step = { phase: Phase; name: 'write' | 'collapse' }

/** One general note. Its phase plays here: the eraser and the pencil, then the gap closing. */
function Paragraph({ note, phase, reduced, tray }: { note: BoardNote; phase?: Phase; reduced: boolean; tray: RefObject<HTMLDivElement | null> }) {
  const root = useRef<HTMLLIElement>(null)
  const fx = useDeskFx()
  const [step, setStep] = useState<Step | null>(null)
  const active = phase && !reduced ? phase : undefined
  const now = step && step.phase === active ? step.name : null

  useLayoutEffect(() => {
    const el = root.current
    if (!active || !el) return
    const ctrl = new AbortController()
    const tools = fxNow(fx)
    const crumbs = tray.current
    if (active.kind === 'add') void writeLine(el, active, tools, ctrl.signal)
    else if (active.kind === 'edit') void rewriteLine(el, active, tools, crumbs, () => setStep({ phase: active, name: 'write' }), ctrl.signal)
    else void eraseLine(el, active, tools, crumbs, () => setStep({ phase: active, name: 'collapse' }), ctrl.signal)
    return () => {
      ctrl.abort()
      cleanUp(el, tools, crumbs)
    }
  }, [active, fx, tray])

  const rewriting = active?.kind === 'edit'
  const old = rewriting && now !== 'write'
  const mode: InkMode = !active ? 'plain' : active.kind === 'add' || (rewriting && now === 'write') ? 'unwritten' : 'letters'
  const k = phase ? Math.max(0, phase.ms - phase.typeMs - phase.eraseMs) / FIXED_MS.book[phase.kind] : 1
  return (
    <li
      ref={root}
      className={`dk-para${phase ? ` is-${phase.kind}` : ''}${now === 'collapse' ? ' is-collapsing' : ''}`}
      style={phase ? ({ '--ms': `${phase.ms}ms`, '--collapse': `${Math.round(420 * k)}ms` } as CSSProperties) : undefined}
    >
      <span className="dk-para__text">
        {rewriting && now === 'write' && (
          <span className="dk-para__ghost" aria-hidden="true">
            {active.oldText}
          </span>
        )}
        <Ink text={old ? (active.oldText ?? note.text) : note.text} spoken={note.text} mode={mode} />
      </span>
    </li>
  )
}
