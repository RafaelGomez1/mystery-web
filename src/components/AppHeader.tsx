import { useTranslation } from 'react-i18next'
import { Link, NavLink, useMatch } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { APP_NAME } from '../config'
import { IconButton } from './IconButton'
import { loadCatalogue } from '../pages/leadPages'
import { IconCatalogue, IconFolder, IconLogOut } from './Icons'

type Props = {
  /** Phone only: the sections sit in a bottom tab bar. A sub-page with its own back link (the case page) leaves it out. */
  tabBar?: boolean
}

/**
 * Header of the Lead's archive pages: brand, the two sections (Mis casos, Catálogo) and the account. From 760px the
 * sections are links in the header; on a phone the same nav is a bottom tab bar, as on the desk.
 */
const preloadCatalogue = () => {
  loadCatalogue().catch(() => undefined)
}

export function AppHeader({ tabBar = true }: Props) {
  const { t } = useTranslation()
  const { userName, signOut } = useLeadAuth()
  // On the case list the brand would link to the page the Lead is already on.
  const onCaseList = useMatch({ path: '/lead', end: true }) !== null
  return (
    <header className={`app-header${tabBar ? '' : ' app-header--no-bar'}`}>
      {onCaseList ? (
        <p className="brand" translate="no">
          {APP_NAME}
        </p>
      ) : (
        <Link to="/lead" className="brand" translate="no">
          {APP_NAME}
        </Link>
      )}
      <nav className="lead-nav" aria-label={t('nav.label')}>
        <NavLink to="/lead" end className="lead-nav__link">
          <IconFolder />
          <span>{t('nav.cases')}</span>
        </NavLink>
        <NavLink
          to="/lead/catalogo"
          className="lead-nav__link"
          // Start downloading the catalogue page on intent, so the tap opens it without the route fallback.
          onPointerEnter={preloadCatalogue}
          onFocus={preloadCatalogue}
        >
          <IconCatalogue />
          <span>{t('nav.catalogue')}</span>
        </NavLink>
      </nav>
      <div className="app-header__user">
        <span className="app-header__name">{userName ?? t('header.defaultName')}</span>
        <IconButton icon={IconLogOut} label={t('common.signOut')} text={t('common.signOut')} className="signout" onClick={() => void signOut()} />
      </div>
    </header>
  )
}
