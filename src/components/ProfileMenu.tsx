import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLeadAuth } from '../auth/useLeadAuth'
import { IconLogOut } from './Icons'

/**
 * The Lead's account, as a round avatar chip in the top bar. It opens a small popover (a bottom sheet on a phone,
 * above the tab bar so navigation never hides) with the name and the sign-out action.
 */
export function ProfileMenu() {
  const { t } = useTranslation()
  const { userName, signOut } = useLeadAuth()
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const chip = useRef<HTMLButtonElement>(null)
  const name = userName ?? t('header.defaultName')

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      chip.current?.focus()
    }
    const onDown = (e: PointerEvent) => root.current && !root.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  return (
    <div className="profile" ref={root}>
      <button
        type="button"
        ref={chip}
        className="profile__chip"
        aria-label={t('header.account', { name })}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
      </button>
      {open && (
        <>
          <div className="profile__scrim" aria-hidden="true" />
          <div id={id} className="profile__panel" role="group" aria-label={t('header.accountPanel')}>
            <div className="profile__who">
              <span className="profile__avatar" aria-hidden="true">
                {name.charAt(0).toUpperCase()}
              </span>
              <div className="profile__text">
                <span className="profile__name" translate="no">
                  {name}
                </span>
                <span className="label">{t('header.signedIn')}</span>
              </div>
            </div>
            <button type="button" className="profile__out" onClick={() => void signOut()}>
              <IconLogOut size={20} />
              <span>{t('common.signOut')}</span>
            </button>
          </div>
        </>
      )}
    </div>
  )
}
