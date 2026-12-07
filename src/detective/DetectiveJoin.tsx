import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router'
import { api, ApiError, type MemberResponse } from '../api/client'
import { seatStore } from '../seat/seatStore'
import '../styles/detective.css'
import { codeFromHash } from './detectiveModel'

const RETRIES = 3

/**
 * Join step of a Detective: the invite code from the Lead's link (`#code=`) or typed. The code is a
 * secret: removed from the address bar once read, never logged or stored. One generic message for every
 * failed code. A browser that already holds a detective seat goes straight back in: registering again
 * would create a second detective with a new name.
 */
export default function DetectiveJoin() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [joined, setJoined] = useState<MemberResponse>()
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
      setJoined(member)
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

  // After a failed join the cursor goes back to the code, so the fix starts where the problem is.
  useEffect(() => {
    if (join.isError) input.current?.focus()
  }, [join.isError])

  if (stored) return <Navigate to={`/detective/${stored.investigationId}`} replace />

  if (joined) {
    return (
      <main className="djoin-d" id="main">
        <section className="notebook welcome" aria-labelledby="welcome-title">
          <h1 className="welcome__title" id="welcome-title">
            <span className="welcome__lead">{t('detective.welcome.lead')}</span>
            <span className="welcome__name" translate="no">{joined.name}</span>
          </h1>
          <p className="welcome__text">{t('detective.welcome.text')}</p>
          <button type="button" className="btn btn--primary" onClick={() => navigate(`/detective/${joined.investigationId}`, { replace: true })}>
            {t('detective.welcome.open')}
          </button>
        </section>
      </main>
    )
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const value = code.trim()
    if (value && !join.isPending) join.mutate(value)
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
        <p className="djoin-d__lead">{join.isPending ? t('detective.join.entering') : t('detective.join.lead')}</p>
        <label className="djoin-d__label" htmlFor="invite-code">
          {t('detective.join.codeLabel')}
        </label>
        <input
          ref={input}
          id="invite-code"
          name="inviteCode"
          className="djoin-d__input"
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
        <p className="djoin-d__error" id="invite-code-error" role="alert">
          {failure}
        </p>
        <button type="submit" className="btn btn--primary" disabled={!code.trim() || join.isPending}>
          {join.isPending ? t('detective.join.entering') : t('detective.join.enter')}
        </button>
      </form>
    </main>
  )
}
