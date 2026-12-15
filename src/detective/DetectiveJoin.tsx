import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { api, ApiError, type MemberResponse } from '../api/client'
import { seatStore } from '../seat/seatStore'
import '../styles/detective.css'
import { DetectiveArrival } from './DetectiveArrival'
import { codeFromHash } from './detectiveModel'

const RETRIES = 3
/** How long "Acceso concedido" holds on the brass code before the teletype (the Display stamps its ticket instead). */
const GRANTED_MS = 650

/**
 * Join step of a Detective: the invite code from the Lead's link (`#code=`) or typed. The code is a
 * secret: removed from the address bar once read, never logged or stored. One generic message for every
 * failed code. A browser that already holds a detective seat goes straight back in: registering again
 * would create a second detective with a new name. An accepted code goes brass for a moment, then Central's teletype
 * prints the posting order and the codename flies into the welcome card.
 */
export default function DetectiveJoin() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  // The accepted member: the code holds brass, then the welcome opens under the teletype.
  const [granted, setGranted] = useState<MemberResponse>()
  const [joined, setJoined] = useState<MemberResponse>()
  const [arriving, setArriving] = useState(true)
  const welcome = useRef<HTMLElement>(null)
  const nameRef = useRef<HTMLSpanElement>(null)
  const open = useRef<HTMLButtonElement>(null)
  const autoSubmitted = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const [stored] = useState(() => (codeFromHash(window.location.hash) ? undefined : seatStore.findByRole('DETECTIVE')))

  const join = useMutation({
    mutationFn: (inviteCode: string) => api.registerDetective(inviteCode),
    // The server picks the name at random and can run out of free ones: asking again is the documented answer.
    retry: (count, error) => error instanceof ApiError && error.code === 'DETECTIVE_NAME_GENERATION_EXHAUSTED' && count < RETRIES,
    retryDelay: 400,
    onSuccess: (member) => {
      seatStore.save({ investigationId: member.investigationId, memberId: member.id, role: 'DETECTIVE', name: member.name ?? undefined })
      setGranted(member)
    },
  })

  useEffect(() => {
    const fromLink = codeFromHash(window.location.hash)
    if (!fromLink) return
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (!autoSubmitted.current) {
      autoSubmitted.current = true
      join.mutate(fromLink)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [])

  useEffect(() => {
    if (!granted) return
    const timer = setTimeout(() => setJoined(granted), GRANTED_MS)
    return () => clearTimeout(timer)
  }, [granted])

  // After a failed join the cursor goes back to the code, so the fix starts where the problem is.
  useEffect(() => {
    if (join.isError) input.current?.focus()
  }, [join.isError])

  if (stored) return <Navigate to={`/detective/${stored.investigationId}`} replace />

  if (joined) {
    return (
      <main className="djoin-d" id="main">
        <section ref={welcome} className="notebook welcome" aria-labelledby="welcome-title">
          <h1 className="welcome__title" id="welcome-title">
            <span className="welcome__lead">{t('detective.welcome.lead')}</span>
            <span ref={nameRef} className="welcome__name" translate="no">
              {joined.name}
            </span>
          </h1>
          <p className="welcome__text">{t('detective.welcome.text')}</p>
          <button ref={open} type="button" className="btn btn--primary" onClick={() => navigate(`/detective/${joined.investigationId}`, { replace: true })}>
            {t('detective.welcome.open')}
          </button>
        </section>
        {arriving && (
          <DetectiveArrival
            name={joined.name ?? undefined}
            target={nameRef}
            reveal={welcome}
            onDone={() => {
              setArriving(false)
              open.current?.focus()
            }}
          />
        )}
      </main>
    )
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const value = code.trim()
    if (value && !join.isPending && !granted) join.mutate(value)
  }

  const failure = !join.isError
    ? ''
    : join.error instanceof ApiError && join.error.code === 'NETWORK'
      ? t('detective.join.networkFailed')
      : join.error instanceof ApiError && join.error.code === 'INVESTIGATION_FULL'
        ? t('detective.join.full')
        : t('detective.join.failed')

  return (
    <main className="djoin-d" id="main">
      <form className="notebook djoin-d__card" onSubmit={onSubmit}>
        <h1 className="djoin-d__title">{t('detective.join.title')}</h1>
        <p className="djoin-d__lead">{join.isPending || granted ? t('detective.join.entering') : t('detective.join.lead')}</p>
        <label className="djoin-d__label" htmlFor="invite-code">
          {t('detective.join.codeLabel')}
        </label>
        <input
          ref={input}
          id="invite-code"
          name="inviteCode"
          className={`djoin-d__input${granted ? ' is-granted' : ''}`}
          readOnly={Boolean(granted)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={code}
          aria-invalid={failure ? true : undefined}
          aria-describedby={failure ? 'invite-code-error' : undefined}
          onChange={(e) => {
            setCode(e.target.value)
            if (join.isError) join.reset()
          }}
        />
        {granted ? (
          <p className="djoin-d__granted" role="status">
            {t('detective.join.granted')}
          </p>
        ) : (
          <p className="djoin-d__error" id="invite-code-error" role="alert">
            {failure}
          </p>
        )}
        <button type="submit" className="btn btn--primary" disabled={!code.trim() || join.isPending || Boolean(granted)}>
          {join.isPending || granted ? t('detective.join.entering') : t('detective.join.enter')}
        </button>
      </form>
    </main>
  )
}
