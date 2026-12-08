import { useTranslation } from 'react-i18next'
import { Link, useMatch } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { APP_NAME } from '../config'
import { IconButton } from './IconButton'
import { IconLogOut } from './Icons'

export function AppHeader() {
  const { t } = useTranslation()
  const { userName, signOut } = useLeadAuth()
  // On the case list the brand would link to the page the Lead is already on.
  const onCaseList = useMatch({ path: '/lead', end: true }) !== null
  return (
    <header className="app-header">
      {onCaseList ? (
        <p className="brand" translate="no">
          {APP_NAME}
        </p>
      ) : (
        <Link to="/lead" className="brand" translate="no">
          {APP_NAME}
        </Link>
      )}
      <div className="app-header__user">
        <span className="app-header__name">{userName ?? t('header.defaultName')}</span>
        <IconButton icon={IconLogOut} label={t('common.signOut')} text={t('common.signOut')} onClick={() => void signOut()} />
      </div>
    </header>
  )
}
