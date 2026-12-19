import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Play } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'
import { introQuery, useFinishIntro } from '../api/hooks'
import type { StreamState } from '../live/useInvestigationStream'
import { IntroUnavailable } from './IntroRoom'
import { useSound } from './sound'

/** "Fin de la escena" is sent this many times, waiting `FINISH_RETRY_MS` times the try number between them. */
export const FINISH_TRIES = 4
export const FINISH_RETRY_MS = 1500

type Props = {
  investigationId: string
  stream: StreamState
  /** The sound question or the arrival is up: the film waits for the screen to be free. */
  covered: boolean
}

/**
 * The film, full screen and nothing over it. The address is signed on every read, so it is read when the film starts
 * and kept: later reads (a replayed `investigation.introStarted`, a refocus) never swap it, or the film would restart.
 * One `error` asks for a fresh address; a second, or no address at all, is the "no aparece" status. At the end the
 * Display tells the API, and the screen stays dark until stage 1 arrives.
 */
export function IntroFilm({ investigationId, stream, covered }: Props) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const snapshot = useSound()
  const video = useRef<HTMLVideoElement>(null)
  const tapButton = useRef<HTMLButtonElement>(null)
  const alive = useRef(true)
  const finishing = useRef(false)
  const intro = useQuery({ ...introQuery(investigationId), gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false })
  const finish = useFinishIntro(investigationId, 'DISPLAY')
  const [src, setSrc] = useState<string | undefined>(undefined)
  // 0 while the first address is in use, 1 once a fresh one was asked for after an error.
  const [rereads, setRereads] = useState(0)
  const [rereading, setRereading] = useState(false)
  const [broken, setBroken] = useState(false)
  const [needsTap, setNeedsTap] = useState(false)
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // What the API says about the film, never what an earlier read left behind.
  const read = intro.isFetchedAfterMount ? intro.data : undefined
  if (!src && !rereading && !broken && read?.url) setSrc(read.url)
  const noFilm = !src && !rereading && read?.phase === 'STARTED' && !read.url
  const over = ended || read?.phase === 'FINISHED'

  // The Tablero's sound setting: muted if chosen, and while the room carried on without sound.
  const silent = snapshot.muted || !snapshot.unlocked
  useEffect(() => {
    if (video.current) video.current.muted = silent
  }, [silent, src])

  const play = useCallback(() => {
    const el = video.current
    if (!el) return
    el.muted = silent
    // A browser that cannot say (no promise) is taken as playing.
    void Promise.resolve(el.play()).then(
      () => setNeedsTap(false),
      () => setNeedsTap(true),
    )
  }, [silent])

  useEffect(() => {
    if (src && !covered && !over) play()
    // `play` follows the sound setting: a change of it must not start the film again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, covered, over])

  useEffect(() => {
    if (needsTap && !covered) tapButton.current?.focus()
  }, [needsTap, covered])

  const sendFinish = async () => {
    for (let attempt = 1; attempt <= FINISH_TRIES; attempt++) {
      try {
        await finish.mutateAsync()
        return
      } catch (error) {
        // A refusal will not change by asking again; a lost line or a server error might.
        if (error instanceof ApiError && error.status > 0 && error.status < 500) return
        if (attempt === FINISH_TRIES || !alive.current) return
        await new Promise((resolve) => setTimeout(resolve, FINISH_RETRY_MS * attempt))
        if (!alive.current) return
      }
    }
  }

  const onEnded = () => {
    if (finishing.current) return
    finishing.current = true
    setEnded(true)
    void sendFinish()
  }

  const onError = () => {
    if (rereads > 0) {
      setBroken(true)
      return
    }
    setRereads(1)
    setSrc(undefined)
    setRereading(true)
    void queryClient
      .fetchQuery({ ...introQuery(investigationId), staleTime: 0 })
      .then((fresh) => {
        if (!alive.current) return
        if (fresh.url) setSrc(fresh.url)
        else if (fresh.phase === 'STARTED') setBroken(true)
      })
      .catch(() => alive.current && setBroken(true))
      .finally(() => alive.current && setRereading(false))
  }

  if (broken || noFilm) return <IntroUnavailable stream={stream} covered={covered} />

  return (
    <div className="iplay">
      {over ? (
        <p className="iplay__after" role="status">
          {t('display.intro.after')}
        </p>
      ) : (
        src && (
          <video
            key={src}
            ref={video}
            className={`iplay__film${needsTap ? ' is-paused' : ''}`}
            src={src}
            playsInline
            preload="auto"
            onEnded={onEnded}
            onError={onError}
          />
        )
      )}
      {needsTap && !over && (
        <div className="gate" role="dialog" aria-modal="true" aria-labelledby="tap-title" aria-describedby="tap-text">
          <div className="gate__card">
            <p className="gate__label">{t('display.intro.tapLabel')}</p>
            <h1 className="gate__title" id="tap-title">
              {t('display.intro.tapTitle')}
            </h1>
            <p className="gate__text" id="tap-text">
              {t('display.intro.tapText')}
            </p>
            <div className="gate__actions">
              <button ref={tapButton} type="button" className="btn btn--primary" onClick={play}>
                <Play size={20} fill="currentColor" strokeWidth={0} aria-hidden="true" focusable="false" />
                {t('display.intro.play')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
