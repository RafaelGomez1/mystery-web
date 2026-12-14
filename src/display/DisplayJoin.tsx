import { useMutation } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { api, ApiError } from '../api/client'
import { IconKey } from '../components/Icons'
import { APP_NAME } from '../config'
import { seatStore } from '../seat/seatStore'
import '../styles/display.css'
import { arrival } from './arrival'
import { useRemote } from './remote'
import { useWallRoot } from './useWallRoot'

const CODE_LENGTH = 8
const GROUP = CODE_LENGTH / 2
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
/** How long "Acceso concedido" holds on the brass code before the wall opens. */
export const GRANTED_MS = 350

/**
 * Join step of the Display: the 8-digit display code, typed on a keyboard, with a remote (digit keys
 * or the on-screen pad), or opened from the Lead's link (`#code=`). The code is a secret: it is never
 * logged, never stored, and removed from the address bar as soon as it is read.
 */
export default function DisplayJoin() {
  const { t } = useTranslation()
  useWallRoot()
  useRemote()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const autoSubmitted = useRef(false)
  // The investigation the accepted code opened: the code goes brass for a moment, then the wall opens on it.
  const [granted, setGranted] = useState<string | null>(null)

  const join = useMutation({
    mutationFn: (value: string) => api.registerDisplay(value),
    onSuccess: (member) => {
      seatStore.save({ investigationId: member.investigationId, memberId: member.id, role: 'DISPLAY' })
      arrival.mark()
      setGranted(member.investigationId)
    },
  })

  useEffect(() => {
    if (!granted) return
    const timer = setTimeout(() => navigate(`/display/${granted}`, { replace: true }), GRANTED_MS)
    return () => clearTimeout(timer)
  }, [granted, navigate])

  const submit = (value: string) => {
    if (value.length === CODE_LENGTH && !join.isPending && !granted) join.mutate(value)
  }

  // Link from the Lead: the code travels in the fragment so it stays out of server logs.
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('code')?.replace(/\D/g, '')
    if (!fromLink) return
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the address fragment */
    setCode(fromLink.slice(0, CODE_LENGTH))
    /* eslint-enable react-hooks/set-state-in-effect */
    if (fromLink.length === CODE_LENGTH && !autoSubmitted.current) {
      autoSubmitted.current = true
      join.mutate(fromLink)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival
  }, [])

  const change = (next: string) => {
    if (granted) return
    const digits = next.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    if (join.isError) join.reset()
    if (digits.length === CODE_LENGTH) submit(digits)
  }

  // The remote's number keys type wherever the focus is: a TV may send them without putting text in the input.
  const typeDigit = useEffectEvent((event: KeyboardEvent) => {
    if (!/^\d$/.test(event.key) || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    const field = input.current
    const selected = event.target === field && field ? field.selectionStart !== field.selectionEnd : false
    change(selected ? code.slice(0, field!.selectionStart!) + event.key + code.slice(field!.selectionEnd!) : code + event.key)
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => typeDigit(event)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit(code)
  }

  const failure =
    join.error instanceof ApiError && join.error.code === 'NETWORK'
      ? t('display.join.networkFailed')
      : join.isError
        ? t('display.join.failed')
        : ''

  return (
    <main className="djoin" id="main">
      <form className="djoin__card" onSubmit={onSubmit}>
        <p className="djoin__tab">
          <IconKey size={24} /> {APP_NAME}
        </p>
        <h1 className="djoin__title">{t('display.join.title')}</h1>
        <p className="djoin__lead">{t('display.join.lead')}</p>

        <label className="djoin__label" htmlFor="display-code">
          {t('display.join.codeLabel')}
        </label>
        {/* One real input (paste, keyboard, fragment and keypad all use it) lies over two groups of four slots, like the Lead's code. */}
        <div className={`djoin__field${granted ? ' is-granted' : ''}`}>
          <div className="djoin__slots" aria-hidden="true">
            {[0, 4].map((from) => (
              <span className="djoin__group" key={from}>
                {Array.from({ length: GROUP }, (_, i) => (
                  <span className={`djoin__slot${code[from + i] ? ' is-filled' : ''}`} key={i}>
                    {code[from + i] ?? '·'}
                  </span>
                ))}
              </span>
            ))}
          </div>
          <input
            ref={input}
            id="display-code"
            name="displayCode"
            className="djoin__input"
            // The pad below is the on-screen keyboard: a TV's own would cover it and take the arrows.
            inputMode="none"
            autoComplete="off"
            autoFocus
            spellCheck={false}
            maxLength={CODE_LENGTH}
            value={code}
            aria-invalid={failure ? true : undefined}
            aria-describedby={failure ? 'display-code-error' : undefined}
            onChange={(e) => change(e.target.value)}
          />
        </div>
        {granted ? (
          <p className="djoin__granted" role="status">
            {t('display.join.granted')}
          </p>
        ) : (
          <p className="djoin__error" id="display-code-error" role="alert">
            {failure}
          </p>
        )}

        <div className="pad" role="group" aria-label={t('display.join.pad')}>
          {DIGITS.map((d) => (
            <button key={d} type="button" className="pad__key" onClick={() => change(code + d)}>
              {d}
            </button>
          ))}
          <button type="button" className="pad__key pad__key--aux" onClick={() => change(code.slice(0, -1))}>
            {t('display.join.delete')}
          </button>
          <button type="button" className="pad__key" onClick={() => change(code + '0')}>
            0
          </button>
          <button type="submit" className="pad__key pad__key--go" disabled={code.length !== CODE_LENGTH || join.isPending || Boolean(granted)}>
            {join.isPending || granted ? t('display.join.entering') : t('display.join.enter')}
          </button>
        </div>
      </form>
    </main>
  )
}
