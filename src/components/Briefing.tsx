import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import type { MemberResponse } from '../api/client'
import { AttemptPips } from '../accusation/AttemptPips'
import { MAX_ATTEMPTS } from '../accusation/accusationModel'
import { config } from '../config'
import { IconButton } from './IconButton'
import { IconBack, IconChat, IconClose, IconFlag, IconFolder, IconForward, IconHelp, IconHintCard, IconLock, IconSmartphone, IconUser } from './Icons'
import { InvitePanel } from './InvitePanel'
import '../styles/accusation.css'
import '../styles/briefing.css'

const STEPS = 5
/** Detective names shown before the rest collapse into "+N". */

type Props = {
  investigationId: string
  /** The display code, when this browser opened the case and still holds it. */
  displayCode?: string
  members: readonly MemberResponse[]
  /** Opened by itself as the desk loads: "Saltar" and "Empezar el caso". Reopened from the desk: a close button and "Volver al caso". */
  first: boolean
  onClose: () => void
}

/**
 * "Cómo se juega": a five-step briefing for the Lead on the three seats and how a case is played. Steps 2 and 3 also
 * set the room up (display code, invite) and show it connecting live. Opens over the live desk; nothing waits on it.
 */
export function Briefing({ investigationId, displayCode, members, first, onClose }: Props) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [step, setStep] = useState(1)
  const nameId = useId()
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  // Each step starts at its heading, for keyboard and screen-reader users.
  const moved = useRef(false)
  useEffect(() => {
    if (moved.current) headingRef.current?.focus()
    moved.current = true
  }, [step])

  const go = (n: number) => setStep(Math.min(STEPS, Math.max(1, n)))
  const heading = (title: string) => (
    <>
      <span className="rule-red" aria-hidden="true" />
      <h2 className="display brief__title" id={titleId} ref={headingRef} tabIndex={-1}>
        {title}
      </h2>
    </>
  )

  return (
    <dialog ref={ref} className="brief" aria-labelledby={nameId}
      aria-describedby={titleId}
      // React passes a nested dialog's close (the invite QR) up to this one: only the guide's own close ends it.
      onClose={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="brief__top">
        <span className="brief__name" id={nameId}>
          {t('briefing.name')}
        </span>
        <span className="brief__rail" aria-hidden="true">
          {Array.from({ length: STEPS }, (_, i) => (
            <i key={i} className={i + 1 < step ? 'is-done' : i + 1 === step ? 'is-now' : ''} />
          ))}
        </span>
        {/* the bar alone shows progress on screen; "N de 5" is for screen readers */}
        <span className="brief__count sr-only">{t('briefing.count', { n: step, total: STEPS })}</span>
        {first ? (
          <button type="button" className="brief__skip" onClick={onClose}>
            {t('briefing.skip')}
          </button>
        ) : (
          <IconButton icon={IconClose} variant="ghost" label={t('briefing.close')} wrapClassName="brief__close" onClick={onClose} />
        )}
      </div>

      <div className="brief__body" data-step={step}>
        <section className="brief__step" key={step}>
          {step === 1 && (
            <>
              {heading(t('briefing.seats.title'))}
              <p className="brief__lede">{t('briefing.seats.lede')}</p>
              <ul className="seats">
                <Seat you who={t('briefing.seats.lead')} tag={t('briefing.seats.leadTag')} job={t('briefing.seats.leadJob')} art={<LeadPhone />} />
                <Seat who={t('briefing.seats.display')} tag={t('briefing.seats.displayTag')} job={t('briefing.seats.displayJob')} art={<RoomScreen />} />
                <Seat who={t('briefing.seats.detectives')} tag={t('briefing.seats.detectivesTag')} job={t('briefing.seats.detectivesJob')} art={<Phones />} />
              </ul>
            </>
          )}

          {step === 2 && (
            <>
              {heading(t('briefing.display.title'))}
              <p className="brief__lede">{t('briefing.display.lede')}</p>
              <div className="brief__cols">
                <DisplaySetup displayCode={displayCode} display={members.find((m) => m.role === 'DISPLAY')} />
                <div>
                  <h3 className="brief__sub">{t('briefing.display.shows')}</h3>
                  <ul className="shows">
                    <Show icon={<IconFlag size={20} />}>{t('briefing.display.showStage')}</Show>
                    <Show icon={<IconHintCard size={20} />}>{t('briefing.display.showReveals')}</Show>
                    <Show icon={<IconFolder size={20} />}>{t('briefing.display.showEvidence')}</Show>
                    <Show icon={<IconSmartphone size={20} />}>
                      <Trans i18nKey="briefing.display.showPhone" components={{ b: <b /> }} />
                    </Show>
                  </ul>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              {heading(t('briefing.detectives.title'))}
              <p className="brief__lede">{t('briefing.detectives.lede')}</p>
              <div className="brief__cols brief__cols--detectives">
                <div className="brief__setup">
                  <div className="brief__invite">
                    <h3 className="brief__sub">{t('briefing.detectives.setup')}</h3>
                    <InvitePanel investigationId={investigationId} compact hint={t('briefing.detectives.issueHint')} />
                  </div>
                  <Joined count={members.filter((m) => m.role === 'DETECTIVE').length} />
                </div>
                <div className="brief__sees">
                  <h3 className="brief__sub">{t('briefing.detectives.sees')}</h3>
                  <ul className="shows">
                    <Show icon={<IconFlag size={20} />}>{t('briefing.detectives.seeStage')}</Show>
                    <Show icon={<IconHintCard size={20} />}>{t('briefing.detectives.seeHints')}</Show>
                    <Show icon={<IconFolder size={20} />}>{t('briefing.detectives.seeEvidence')}</Show>
                    <Show icon={<IconLock size={20} />} muted>
                      {t('briefing.detectives.cannot')}
                    </Show>
                  </ul>
                </div>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              {heading(t('briefing.loop.title'))}
              <p className="brief__lede">
                {t('briefing.loop.lede')}
                <span className="brief__lede-warn">
                  {' '}
                  <IconLock size={16} /> {t('briefing.loop.warn')}
                </span>
              </p>
              <ol className="loop">
                <Beat n={1} title={t('briefing.loop.readTitle')} text={t('briefing.loop.readText')}>
                  <div className="mini-mast">
                    <span className="rule-red" />
                    <b>{t('briefing.loop.miniStage')}</b>
                    <i>{t('briefing.loop.miniChallenge')}</i>
                  </div>
                </Beat>
                <Beat n={2} title={t('briefing.loop.hintTitle')} text={t('briefing.loop.hintText')}>
                  <div className="mini-file">
                    <span className="mini-file__tab">{t('briefing.loop.miniHint')}</span>
                    <span className="mini-bars" />
                    <span className="mini-stamp">{t('briefing.loop.miniSealed')}</span>
                  </div>
                </Beat>
                <Beat n={3} title={t('briefing.loop.solutionTitle')} text={t('briefing.loop.solutionText')}>
                  <div className="mini-file mini-file--solution">
                    <span className="mini-file__tab">{t('briefing.loop.miniSolution')}</span>
                    <span className="mini-bars mini-bars--two" />
                    <span className="mini-stamp">{t('briefing.loop.miniConfidential')}</span>
                  </div>
                </Beat>
                <Beat n={4} title={t('briefing.loop.unlockTitle')} text={t('briefing.loop.unlockText')}>
                  <div className="mini-next">
                    <b>{t('briefing.loop.miniNext')}</b>
                    <span>{t('briefing.loop.miniUnlock')}</span>
                  </div>
                </Beat>
              </ol>
              <p className="brief__warn">
                <IconLock size={20} />
                <span>{t('briefing.loop.warn')}</span>
              </p>
            </>
          )}

          {step === 5 && (
            <>
              {heading(t('briefing.accusation.title'))}
              <p className="brief__lede">
                <Trans i18nKey="briefing.accusation.lede" components={{ b: <b /> }} />
              </p>
              <div className="brief__cols">
                <div className="lineup-wrap">
                  <div className="lineup" aria-hidden="true">
                    {[1, 2, 3].map((n) => (
                      <span key={n} className="lineup__print">
                        <Suspect />
                        <span className="lineup__cap">?</span>
                      </span>
                    ))}
                  </div>
                  <AttemptPips left={MAX_ATTEMPTS} />
                </div>
                <div>
                  <ul className="shows brief__rules">
                    <Show icon={<IconChat size={20} />}>
                      <Trans i18nKey="briefing.accusation.together" components={{ b: <b /> }} />
                    </Show>
                    <Show icon={<IconUser size={20} />}>{t('briefing.accusation.miss')}</Show>
                    <Show icon={<IconFlag size={20} />}>{t('briefing.accusation.end')}</Show>
                  </ul>
                  {first && (
                    <p className="brief__note">
                      <Trans i18nKey="briefing.accusation.again" components={{ help: <IconHelp size={16} /> }} />
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <div className="brief__foot">
        {step > 1 && (
          <button type="button" className="btn btn--secondary brief__back" onClick={() => go(step - 1)}>
            <IconBack size={18} />
            <span>{t('briefing.back')}</span>
          </button>
        )}
        {step < STEPS ? (
          <button type="button" className="btn btn--secondary brief__next" onClick={() => go(step + 1)}>
            <span>{t('briefing.next')}</span>
            <IconForward size={18} />
          </button>
        ) : (
          <button type="button" className="btn btn--primary brief__next" onClick={onClose}>
            {first ? t('briefing.start') : t('briefing.resume')}
          </button>
        )}
      </div>
    </dialog>
  )
}

function Seat({ who, tag, job, art, you = false }: { who: string; tag: string; job: string; art: ReactNode; you?: boolean }) {
  return (
    <li className={`seat${you ? ' seat--you' : ''}`}>
      {art}
      <p className="seat__who">{who}</p>
      <p className="seat__tag">{tag}</p>
      <p className="seat__job">{job}</p>
    </li>
  )
}

function Show({ icon, muted = false, children }: { icon: ReactNode; muted?: boolean; children: ReactNode }) {
  return (
    <li className={muted ? 'is-no' : undefined}>
      {icon}
      <span>{children}</span>
    </li>
  )
}

function Beat({ n, title, text, children }: { n: number; title: string; text: string; children: ReactNode }) {
  return (
    <li>
      <div className="mini" aria-hidden="true">
        {children}
      </div>
      <div className="beat">
        <h3>
          <span className="beat__n" aria-hidden="true">
            {n}
          </span>
          {title}
        </h3>
        <p>{text}</p>
      </div>
    </li>
  )
}

/** The display code as Sala shows it, where to type it, and a lamp that lights when the room screen joins. */
function DisplaySetup({ displayCode, display }: { displayCode?: string; display?: MemberResponse }) {
  const { t, i18n } = useTranslation()
  const host = config.publicAppUrl.replace(/^https?:\/\//, '')
  return (
    <div className="brief__setup">
      <h3 className="brief__sub">{t('briefing.display.setup')}</h3>
      {display ? null : displayCode ? (
        <>
          <ol className="howto">
            <li>
              <span>
                {t('briefing.display.goTo')} <span className="howto__url" translate="no">{`${host}/display/join`}</span>
              </span>
            </li>
            <li>
              <span>{t('briefing.display.typeCode')}</span>
            </li>
          </ol>
          <div className="stub-wrap">
            <section className="stub" aria-label={t('desk.displayCode')}>
              <span className="stub__side" aria-hidden="true">
                <span>{t('desk.displayStub')}</span>
              </span>
              <div className="stub__body">
                <p className="stub__head" aria-hidden="true">
                  {t('desk.displayCode')}
                </p>
                <p className="code" translate="no">
                  <span className="sr-only">{displayCode.split('').join(' ')}</span>
                  <span aria-hidden="true">{displayCode.slice(0, 4)}</span>
                  <span aria-hidden="true">{displayCode.slice(4)}</span>
                </p>
                <p className="stub__foot">{t('briefing.display.validOne')}</p>
              </div>
            </section>
          </div>
        </>
      ) : (
        <div className="stub-hidden">
          <p className="title">{t('briefing.display.hiddenTitle')}</p>
          <p>{t('briefing.display.hiddenText')}</p>
        </div>
      )}
      {(display || displayCode) && (
        <p className={`brief-lamp${display ? ' is-on' : ''}`} role="status">
          <span className="brief-lamp__dot" aria-hidden="true" />
          {display ? (
            <span>
              <b>{t('briefing.display.connected')}</b>
              {t('members.since', { time: new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' }).format(new Date(display.registeredAt)) })}
            </span>
          ) : (
            <span>{t('briefing.display.waiting')}</span>
          )}
        </p>
      )}
    </div>
  )
}

/** Who has joined, with the names that arrive while the step is open marked so they flash in. */
function Joined({ count }: { count: number }) {
  const { t } = useTranslation()
  const [initial] = useState(count)
  const headId = useId()
  return (
    <section className="joined" aria-labelledby={headId}>
      <h4 className="label" id={headId}>
        {t('briefing.detectives.joined')}
      </h4>
      {/* keyed on the count, so each join remounts it and replays the brass bump */}
      <span key={count} className={count > initial ? 'joined__n is-bump' : 'joined__n'} aria-hidden="true">
        {count}
      </span>
      <span className="sr-only" role="status">
        {t('briefing.detectives.joinedCount', { count })}
      </span>
    </section>
  )
}

/* Line drawings of the three seats. Decorative: each seat's text says the same. */
function LeadPhone() {
  return (
    <svg className="seat__art" viewBox="0 0 60 100" aria-hidden="true">
      <rect className="art-stroke" x="6" y="4" width="48" height="92" rx="7" />
      <rect className="art-ink" x="13" y="16" width="26" height="4" />
      <rect className="art-ink" x="13" y="24" width="18" height="3" />
      <rect className="art-lit" x="13" y="36" width="34" height="22" rx="1" />
      <rect className="art-ink" x="13" y="64" width="34" height="10" rx="1" />
      <rect className="art-ink" x="13" y="78" width="34" height="10" rx="1" />
    </svg>
  )
}
function RoomScreen() {
  return (
    <svg className="seat__art" viewBox="0 0 150 100" aria-hidden="true">
      <rect className="art-stroke" x="4" y="8" width="142" height="80" rx="4" />
      <rect className="art-ink" x="14" y="18" width="40" height="5" />
      <rect className="art-ink" x="14" y="28" width="28" height="3" />
      <rect className="art-ink" x="16" y="42" width="22" height="28" transform="rotate(-4 27 56)" />
      <rect className="art-ink" x="44" y="40" width="22" height="28" transform="rotate(3 55 54)" />
      <rect className="art-ink" x="76" y="44" width="22" height="20" transform="rotate(-2 87 54)" />
      <rect className="art-ink" x="108" y="18" width="28" height="58" rx="1" />
      <path className="art-stroke" d="M55 95h40" />
    </svg>
  )
}
function Phones() {
  return (
    <svg className="seat__art" viewBox="0 0 110 100" aria-hidden="true">
      <rect className="art-stroke" x="4" y="14" width="36" height="72" rx="6" transform="rotate(-8 22 50)" />
      <rect className="art-stroke" x="66" y="14" width="36" height="72" rx="6" transform="rotate(8 84 50)" />
      <rect className="art-stroke" x="35" y="6" width="40" height="84" rx="6" />
      <rect className="art-ink" x="42" y="18" width="22" height="4" />
      <rect className="art-ink" x="42" y="27" width="26" height="12" rx="1" />
      <rect className="art-ink" x="42" y="43" width="26" height="12" rx="1" />
    </svg>
  )
}
/** A faceless suspect on a print: the briefing is the same for every case, so it shows nobody from this one. */
function Suspect() {
  return (
    <svg className="lineup__photo" viewBox="0 0 80 80" aria-hidden="true">
      <rect width="80" height="80" className="suspect__bg" />
      <circle cx="40" cy="32" r="14" className="suspect__fig" />
      <path d="M12 80c2-18 14-26 28-26s26 8 28 26z" className="suspect__fig" />
    </svg>
  )
}
