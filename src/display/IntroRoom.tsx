import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { VideoOff } from 'lucide-react'
import type { MemberResponse } from '../api/client'
import { ConnectionLamp } from '../components/ConnectionLamp'
import { IconDetective, IconInspector } from '../components/Icons'
import { APP_NAME } from '../config'
import type { StreamState } from '../live/useInvestigationStream'
import { SoundControl } from './SoundControl'

/** How long a detective who walked in is marked "Recién llegado". */
export const NEWCOMER_MS = 6000

/**
 * The members that appear after the first read, for `NEWCOMER_MS` each. The first read is the room as it was found:
 * nobody in it is a newcomer.
 */
function useNewcomers(idsKey: string | undefined): ReadonlySet<string> {
  const known = useRef<Set<string> | null>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (idsKey === undefined) return
    const ids = idsKey ? idsKey.split(',') : []
    if (!known.current) {
      known.current = new Set(ids)
      return
    }
    const seen = known.current
    const added = ids.filter((id) => !seen.has(id))
    ids.forEach((id) => seen.add(id))
    if (added.length === 0) return
    setFresh((now) => new Set([...now, ...added]))
    timers.current.push(
      setTimeout(() => {
        setFresh((now) => new Set([...now].filter((id) => !added.includes(id))))
      }, NEWCOMER_MS),
    )
  }, [idsKey])
  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(clearTimeout)
  }, [])
  return fresh
}

type ShellProps = {
  stream: StreamState
  /** Something sits above the room (the sound question, the arrival): focus waits for it to go. */
  covered: boolean
  children: ReactNode
}

/**
 * The desk before and instead of the wall: brand, lamp and the sound button on top, one scene below. The sound
 * button is the only control, so it holds focus (docs/tv-remote.md R5).
 */
function IntroShell({ stream, covered, children }: ShellProps) {
  const root = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!covered) root.current?.querySelector<HTMLElement>('.sound__button')?.focus()
  }, [covered])
  return (
    <main ref={root} className="iwait" id="main">
      <header className="iwait__top">
        <p className="iwait__brand" translate="no">
          {APP_NAME}
        </p>
        <div className="iwait__status">
          <ConnectionLamp state={stream} />
          <SoundControl />
        </div>
      </header>
      {children}
    </main>
  )
}

type WaitingProps = Omit<ShellProps, 'children'> & {
  title: string
  members: readonly MemberResponse[] | undefined
}

/** The case is open and the Inspector has not given the signal: who is on duty, and nothing else. */
export function IntroWaiting({ title, members, stream, covered }: WaitingProps) {
  const { t } = useTranslation()
  const inspectors = members?.filter((m) => m.role === 'LEAD') ?? []
  const detectives = members?.filter((m) => m.role === 'DETECTIVE') ?? []
  const fresh = useNewcomers(members && detectives.map((m) => m.id).join(','))
  const count = inspectors.length + detectives.length

  return (
    <IntroShell stream={stream} covered={covered}>
      <section className="iwait__stage" aria-labelledby="intro-title">
        <div className="iwait__head">
          <p className="iwait__label">{t('display.intro.label')}</p>
          <span className="iwait__rule" aria-hidden="true" />
          <h1 className="iwait__title" id="intro-title">
            {title}
          </h1>
          <p className="iwait__lead">
            {t('display.intro.waiting')}
            <small>{t('display.intro.withSound')}</small>
          </p>
        </div>
        {members && (
          <div className="iwait__roster">
            <p className="iwait__label" aria-live="polite">
              {t('display.intro.onDuty', { count })}
            </p>
            <ul className="iwait__list">
              {inspectors.map((m) => (
                <li key={m.id} className="is-lead">
                  <IconInspector size={21} />
                  {t('display.intro.inspector')}
                </li>
              ))}
              {detectives.map((m) => (
                <li key={m.id} className={fresh.has(m.id) ? 'is-new' : undefined}>
                  <IconDetective size={21} />
                  {m.name}
                  {fresh.has(m.id) && <small>{t('display.intro.newcomer')}</small>}
                </li>
              ))}
              {detectives.length === 0 && <li className="is-empty">{t('display.intro.empty')}</li>}
            </ul>
          </div>
        )}
      </section>
    </IntroShell>
  )
}

/** The film cannot be played: the Inspector's skip is the way on, and it needs nothing from this screen. */
export function IntroUnavailable({ stream, covered }: Omit<ShellProps, 'children'>) {
  const { t } = useTranslation()
  return (
    <IntroShell stream={stream} covered={covered}>
      <section className="ifail" role="alert">
        <VideoOff size={40} strokeWidth={1.75} aria-hidden="true" focusable="false" />
        <h1>{t('display.intro.unavailableTitle')}</h1>
        <p>{t('display.intro.unavailableText')}</p>
      </section>
    </IntroShell>
  )
}
