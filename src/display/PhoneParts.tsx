import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { previewText, type Thread, type Who } from './phoneModel'

/** Small pieces of the phone screen: icons, avatars, status bar, lock screen and home screen. */

export type PhoneCharacter = { id: string; name: string; imageUrl?: string }

function Svg({ size = 24, children, className }: { size?: number | string; children: ReactNode; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const PhIconChat = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M4 5h16a1 1 0 011 1v10a1 1 0 01-1 1h-9l-5 4v-4H4a1 1 0 01-1-1V6a1 1 0 011-1z" />
  </Svg>
)
export const PhIconHandset = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M5 4h3.5l1.5 4-2 1.5a11 11 0 006.5 6.5L16 14l4 1.5V19a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z" />
  </Svg>
)
export const PhIconHangUp = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M3 14.5c5-4 13-4 18 0v2.5a1 1 0 01-1 1h-3l-1-3a11 11 0 00-8 0l-1 3H4a1 1 0 01-1-1v-2.5z" />
  </Svg>
)
export const PhIconBack = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)
export const PhIconPlay = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M7 4.5v15l12-7.5-12-7.5z" />
  </Svg>
)
export const PhIconPause = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M8 5v14M16 5v14" />
  </Svg>
)
export const PhIconImage = (p: { size?: number | string }) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.75" />
    <path d="M21 16l-5-5-8 8" />
  </Svg>
)
export const PhIconUser = (p: { size?: number | string }) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="3.75" />
    <path d="M4.5 20a7.5 7.5 0 0115 0" />
  </Svg>
)
export const PhIconUp = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M6 15l6-6 6 6" />
  </Svg>
)
export const PhIconClose = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)
const PhIconMissed = (p: { size?: number | string }) => (
  <Svg {...p}>
    <path d="M4 4l8 8M4 9V4h5" />
    <path d="M12 12l1 3h4l3 3a1 1 0 01-1 1A14 14 0 015 9a1 1 0 011-1z" />
  </Svg>
)

/** A tiny pictogram per inert app slot: the phone is a prop, only two apps work. */
const GLYPHS = [
  <path key="a" d="M4 17l5-6 4 4 3-3 4 5H4z" />,
  <g key="b"><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></g>,
  <g key="c"><rect x="4" y="5" width="16" height="15" rx="1.5" /><path d="M4 10h16M9 3v4M15 3v4" /></g>,
  <g key="d"><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /></g>,
  <g key="e"><path d="M4 8h16M4 12h16M4 16h10" /></g>,
  <g key="f"><path d="M12 4l7 4v8l-7 4-7-4V8l7-4z" /></g>,
]

export function PhoneAvatar({ who, characters }: { who: Who; characters: PhoneCharacter[] }) {
  const { t } = useTranslation()
  const character = who.characterId ? characters.find((c) => c.id === who.characterId) : undefined
  if (character?.imageUrl) {
    return <img className="ph-avatar" src={character.imageUrl} alt={t('display.phone.avatarOf', { name: who.name })} />
  }
  return (
    <span className={`ph-avatar ph-avatar--${who.chief ? 'chief' : who.known ? 'initial' : 'unknown'}`} aria-hidden="true">
      {who.known ? who.name.trim().charAt(0).toUpperCase() : <PhIconUser size="62%" />}
    </span>
  )
}

export function PhoneStatusBar({ time }: { time: string }) {
  const { t } = useTranslation()
  return (
    <div className="ph-status">
      <span className="ph-status__time">{time}</span>
      <span className="ph-status__hole" aria-hidden="true" />
      <span className="ph-status__icons">
        <svg className="ph-status__signal" viewBox="0 0 18 12" role="img" aria-label={t('display.phone.signal')}>
          <rect x="0" y="8" width="3" height="4" rx="0.5" fill="currentColor" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="0.5" fill="currentColor" />
          <rect x="10" y="3" width="3" height="9" rx="0.5" fill="currentColor" />
          <rect x="15" y="0" width="3" height="12" rx="0.5" fill="currentColor" />
        </svg>
        <svg className="ph-status__battery" viewBox="0 0 26 12" role="img" aria-label={t('display.phone.battery')}>
          <rect x="0.75" y="0.75" width="21" height="10.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="3" y="3" width="13" height="6" rx="1" fill="currentColor" />
          <rect x="23" y="4" width="2" height="4" rx="0.8" fill="currentColor" />
        </svg>
      </span>
    </div>
  )
}

export function PhoneLock({
  time,
  date,
  threads,
  missed,
  onUnlock,
  onOpenThread,
  onOpenCalls,
  characters,
}: {
  time: string
  date: string
  threads: Thread[]
  missed: number
  onUnlock: () => void
  onOpenThread: (key: string) => void
  onOpenCalls: () => void
  characters: PhoneCharacter[]
}) {
  const { t } = useTranslation()
  const unread = threads.filter((th) => th.unread > 0).slice(0, 3)
  return (
    <div className="ph-lock" aria-label={t('display.phone.lockLabel')}>
      <p className="ph-lock__time">{time}</p>
      <p className="ph-lock__date">{date}</p>
      <ul className="ph-lock__stack">
        {unread.map((th) => (
          <li key={th.key}>
            <button type="button" className="ph-note" onClick={() => onOpenThread(th.key)}>
              <PhoneAvatar who={th.who} characters={characters} />
              <span className="ph-note__body">
                <strong>{th.who.name}</strong>
                <span>{previewText(th, t)}</span>
              </span>
            </button>
          </li>
        ))}
        {missed > 0 && (
          <li>
            <button type="button" className="ph-note" onClick={onOpenCalls}>
              <span className="ph-avatar ph-avatar--initial" aria-hidden="true">
                <PhIconMissed size="62%" />
              </span>
              <span className="ph-note__body">
                <strong>{t('display.phone.appCalls')}</strong>
                <span>{t('display.phone.badgeMissed', { count: missed })}</span>
              </span>
            </button>
          </li>
        )}
      </ul>
      <button type="button" className="ph-lock__unlock" onClick={onUnlock} data-ph-first>
        <PhIconUp size="1.4em" />
        <span>{t('display.phone.unlock')}</span>
      </button>
    </div>
  )
}

export function PhoneHome({
  unread,
  missed,
  onOpenMessages,
  onOpenCalls,
}: {
  unread: number
  missed: number
  onOpenMessages: () => void
  onOpenCalls: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="ph-home" aria-label={t('display.phone.home')}>
      <ul className="ph-home__grid" aria-hidden="true">
        {GLYPHS.map((g, i) => (
          <li key={i} className="ph-slot">
            <Svg size="55%">{g}</Svg>
          </li>
        ))}
      </ul>
      <ul className="ph-dock">
        <li>
          <AppIcon
            label={t('display.phone.appCalls')}
            badge={missed}
            badgeLabel={t('display.phone.badgeMissed', { count: missed })}
            onClick={onOpenCalls}
            first
          >
            <PhIconHandset size="58%" />
          </AppIcon>
        </li>
        <li>
          <AppIcon
            label={t('display.phone.appMessages')}
            badge={unread}
            badgeLabel={t('display.phone.badgeUnread', { count: unread })}
            onClick={onOpenMessages}
          >
            <PhIconChat size="58%" />
          </AppIcon>
        </li>
      </ul>
    </div>
  )
}

function AppIcon({
  label,
  badge,
  badgeLabel,
  onClick,
  children,
  first,
}: {
  label: string
  badge: number
  badgeLabel: string
  onClick: () => void
  children: ReactNode
  first?: boolean
}) {
  return (
    <button type="button" className="ph-app" onClick={onClick} data-ph-first={first ? '' : undefined}>
      <span className="ph-app__tile">
        {children}
        {badge > 0 && (
          <span className="ph-app__badge" aria-hidden="true">
            {badge}
          </span>
        )}
      </span>
      <span className="ph-app__label">{label}</span>
      {badge > 0 && <span className="sr-only">{badgeLabel}</span>}
    </button>
  )
}

export { PhIconMissed }
