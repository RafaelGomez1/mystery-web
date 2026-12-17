import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { api, ApiError } from '../api/client'
import { IconAlert } from '../components/Icons'
import { APP_NAME } from '../config'
import { seatStore } from '../seat/seatStore'
import '../styles/display.css'
import { arrival } from './arrival'
import { loadDisplayLive } from './displayPages'
import { useRemote } from './remote'
import { sound } from './sound'
import { useWallRoot } from './useWallRoot'
import { prefetchWall } from './wallQueries'

const CODE_LENGTH = 8
const GROUP = CODE_LENGTH / 2
/** Two rows of five: about the same travel for a remote as a phone pad, and the height goes to the ticket. */
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
/** How long the "Acceso concedido" stamp holds on the ticket before the wall opens: enough to land and be read. */
export const GRANTED_MS = 700

/**
 * Join step of the Display: the blank copy of the Lead's ticket. The 8-digit display code is typed or pasted from a
 * keyboard, entered with a remote (digit keys or the on-screen pad), or opened from the Lead's link (`#code=`). The
 * ticket only shows it: there is no text field, because a TV keeps the remote's keys to itself while one has focus
 * (docs/tv-remote.md, R7). The code is a secret: it is never logged, never stored, and removed from the address bar
 * as soon as it is read.
 */
export default function DisplayJoin() {
  const { t } = useTranslation()
  useWallRoot()
  useRemote()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const deleteKey = useRef<HTMLButtonElement>(null)
  const enterKey = useRef<HTMLButtonElement>(null)
  const [code, setCode] = useState('')
  const autoSubmitted = useRef(false)
  // The investigation the accepted code opened: the ticket is stamped, then the wall opens on it.
  const [granted, setGranted] = useState<string | null>(null)

  // The code takes a while to type with a remote: the sounds, the wall's code and its handwriting arrive meanwhile
  // instead of competing with the wall's photos. Whatever fails is asked for again where it is needed.
  useEffect(() => {
    sound.preload()
    loadDisplayLive().catch(() => {})
    document.fonts?.load('600 1rem Caveat').catch(() => {})
  }, [])

  const join = useMutation({
    mutationFn: (value: string) => api.registerDisplay(value),
    onSuccess: (member) => {
      seatStore.save({ investigationId: member.investigationId, memberId: member.id, role: 'DISPLAY' })
      arrival.mark()
      void prefetchWall(queryClient, member.investigationId)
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
    // One more digit on a full code changes nothing: it must not send the same wrong code again.
    if (digits === code) return
    setCode(digits)
    if (join.isError) join.reset()
    if (digits.length === CODE_LENGTH) submit(digits)
  }

  const networkFailed = join.error instanceof ApiError && join.error.code === 'NETWORK'
  const refused = join.isError && !networkFailed

  // A refused code stays on the ticket to be compared; the next digit starts a new one.
  const addDigit = (digit: string) => change(refused && code.length === CODE_LENGTH ? digit : code + digit)
  const removeDigit = () => change(code.slice(0, -1))

  // Number keys, Backspace and paste work wherever the focus is.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (/^\d$/.test(event.key)) addDigit(event.key)
    // On an empty code Backspace is left alone: it is Back on some remotes.
    else if (event.key === 'Backspace' && code) removeDigit()
    else return
    event.preventDefault()
  })
  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    const digits = event.clipboardData?.getData('text').replace(/\D/g, '')
    if (digits) change(digits)
  })
  useEffect(() => {
    const key = (event: KeyboardEvent) => onKey(event)
    const paste = (event: ClipboardEvent) => onPaste(event)
    window.addEventListener('keydown', key)
    window.addEventListener('paste', paste)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('paste', paste)
    }
  }, [])

  // After a failure, OK is already on the way out of it: try again, or correct the code.
  useEffect(() => {
    if (join.error) (networkFailed ? enterKey : deleteKey).current?.focus()
  }, [join.error, networkFailed])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit(code)
  }

  const failure = networkFailed ? t('display.join.networkFailed') : refused ? t('display.join.failed') : ''

  return (
    <main className="djoin" id="main">
      <form className="djoin__stage" onSubmit={onSubmit}>
        <p className="djoin__brand">{APP_NAME}</p>
        <div className="djoin__head">
          <span className="djoin__rule" aria-hidden="true" />
          <h1 className="djoin__title">{t('display.join.title')}</h1>
          <p className="djoin__lead">{t('display.join.lead')}</p>
        </div>

        <div className="djoin__desk">
          {/* The blank copy of the ticket on the Lead's phone (`.stub`): the code is typed onto it. */}
          <div className={`djoin__ticket${failure ? ' is-failed' : ''}`}>
            <p className="djoin__side" aria-hidden="true">
              <span>{t('desk.displayStub')}</span>
            </p>
            <div className="djoin__body">
              <div className="djoin__row">
                <span className="djoin__label" id="display-code-label">
                  {t('display.join.codeLabel')}
                </span>
                <span className="djoin__one">{t('briefing.display.validOne')}</span>
              </div>
              {/* Two groups of four slots, like the Lead's code. Read out digit by digit as it fills. */}
              <div className="djoin__field" role="group" aria-labelledby="display-code-label" aria-describedby={failure ? 'display-code-error' : undefined}>
                <span className="sr-only" aria-live="polite">
                  {code.split('').join(' ')}
                </span>
                <div className="djoin__slots" aria-hidden="true">
                  {[0, GROUP].map((from) => (
                    <span className="djoin__group" key={from}>
                      {Array.from({ length: GROUP }, (_, i) => {
                        const digit = code[from + i]
                        return (
                          <span className={`djoin__slot${digit ? ' is-filled' : from + i === code.length ? ' is-next' : ''}`} key={i}>
                            {digit && <span className="djoin__digit">{digit}</span>}
                          </span>
                        )
                      })}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {granted && (
              <span className="djoin__stamp" aria-hidden="true">
                {t('display.join.granted')}
              </span>
            )}
          </div>

          {granted ? (
            <p className="djoin__note djoin__note--granted" role="status">
              {t('display.join.granted')}
            </p>
          ) : (
            <p className="djoin__note djoin__note--error" id="display-code-error" role="alert">
              {failure && <IconAlert size={24} />}
              {failure}
            </p>
          )}

          <div className="pad" role="group" aria-label={t('display.join.pad')}>
            {DIGITS.map((d, i) => (
              <button key={d} type="button" className="pad__key" autoFocus={i === 0} onClick={() => addDigit(d)}>
                {d}
              </button>
            ))}
            <button ref={deleteKey} type="button" className="pad__key pad__key--delete" onClick={removeDigit}>
              {t('display.join.delete')}
            </button>
            <button ref={enterKey} type="submit" className="pad__key pad__key--go" disabled={code.length !== CODE_LENGTH || join.isPending || Boolean(granted)}>
              {join.isPending || granted ? t('display.join.entering') : t('display.join.enter')}
            </button>
          </div>
        </div>
      </form>
    </main>
  )
}
