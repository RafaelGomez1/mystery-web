import { useMutation } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { api, ApiError } from '../api/client'
import { seatStore } from '../seat/seatStore'
import '../styles/detective.css'
import { DetectiveArrival, type JoinOutcome, type Refusal } from './DetectiveArrival'
import { codeFromHash } from './detectiveModel'

const RETRIES = 3

/** Why the server turned the code down, as the teletype prints it. Every bad code reads the same: the code is never echoed. */
function refusalOf(error: unknown): Refusal {
  if (error instanceof ApiError && error.code === 'NETWORK') return 'network'
  if (error instanceof ApiError && error.code === 'INVESTIGATION_FULL') return 'full'
  return 'invalid'
}

/**
 * Join step of a Detective. Detectives never type a code: they arrive from the Lead's QR or link (`#code=`). The code is a
 * secret: removed from the address bar once read, kept in memory for a retry, never logged or stored. The page opens on
 * Central's teletype straight away, which waits on the line while the code is checked and then prints the posting order
 * (the codename flies into the welcome card) or why it was turned down. A link without a code asks for the link again.
 * A link opened in the same tab later (a new pass pasted over a refusal) changes only the `#`, which loads nothing: the
 * page takes that code too. A browser that already holds a detective seat goes straight back in: registering again
 * would create a second detective with a new name.
 */
export default function DetectiveJoin() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [code, setCode] = useState(() => codeFromHash(window.location.hash))
  const [stored] = useState(() => (code ? undefined : seatStore.findByRole('DETECTIVE')))
  // Each try gets a fresh machine: a retry after a cut line rolls it up and waits on the line again.
  const [attempt, setAttempt] = useState(0)
  const [arriving, setArriving] = useState(true)
  const welcome = useRef<HTMLElement>(null)
  const nameRef = useRef<HTMLSpanElement>(null)
  const open = useRef<HTMLButtonElement>(null)
  const sent = useRef(false)

  const join = useMutation({
    mutationFn: (inviteCode: string) => api.registerDetective(inviteCode),
    // The server picks the name at random and can run out of free ones: asking again is the documented answer.
    retry: (count, error) => error instanceof ApiError && error.code === 'DETECTIVE_NAME_GENERATION_EXHAUSTED' && count < RETRIES,
    retryDelay: 400,
    onSuccess: (member) => {
      seatStore.save({ investigationId: member.investigationId, memberId: member.id, role: 'DETECTIVE', name: member.name ?? undefined })
    },
  })

  const forgetHash = () => window.history.replaceState(null, '', window.location.pathname + window.location.search)

  /** Sends a code on a fresh machine, which rolls up and waits on the line. */
  const send = (next: string) => {
    join.reset()
    setCode(next)
    setArriving(true)
    setAttempt((n) => n + 1)
    join.mutate(next)
  }

  useEffect(() => {
    if (!code) return
    forgetHash()
    if (!sent.current) {
      sent.current = true
      join.mutate(code)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [])

  const onHashChange = useEffectEvent(() => {
    const next = codeFromHash(window.location.hash)
    if (!next) return
    forgetHash()
    send(next)
  })
  useEffect(() => {
    const listener = () => onHashChange()
    window.addEventListener('hashchange', listener)
    return () => window.removeEventListener('hashchange', listener)
  }, [])

  if (stored) return <Navigate to={`/detective/${stored.investigationId}`} replace />

  if (!code) {
    return (
      <main className="djoin-d" id="main">
        <section className="notebook djoin-d__card" aria-labelledby="nocode-title">
          <h1 className="djoin-d__title" id="nocode-title">
            {t('detective.join.noCodeTitle')}
          </h1>
          <p className="djoin-d__lead">{t('detective.join.noCodeText')}</p>
        </section>
      </main>
    )
  }

  const member = join.data
  const outcome: JoinOutcome = member
    ? { kind: 'accepted', name: member.name ?? undefined }
    : join.isError
      ? { kind: 'refused', reason: refusalOf(join.error) }
      : { kind: 'waiting' }

  return (
    <main className="djoin-d" id="main">
      {member && (
        <section ref={welcome} className="notebook welcome" aria-labelledby="welcome-title">
          <h1 className="welcome__title" id="welcome-title">
            <span className="welcome__lead">{t('detective.welcome.lead')}</span>
            <span ref={nameRef} className="welcome__name" translate="no">
              {member.name}
            </span>
          </h1>
          <p className="welcome__text">{t('detective.welcome.text')}</p>
          <button ref={open} type="button" className="btn btn--primary" onClick={() => navigate(`/detective/${member.investigationId}`, { replace: true })}>
            {t('detective.welcome.open')}
          </button>
        </section>
      )}
      {arriving && (
        <DetectiveArrival
          key={attempt}
          outcome={outcome}
          target={nameRef}
          reveal={welcome}
          onRetry={() => send(code)}
          onDone={() => {
            setArriving(false)
            open.current?.focus()
          }}
        />
      )}
    </main>
  )
}
