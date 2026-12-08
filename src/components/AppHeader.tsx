import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { APP_NAME } from '../config'
import { IconButton } from './IconButton'
import { IconLogOut } from './Icons'

export function AppHeader() {
  const { t } = useTranslation()
  const { userName, signOut } = useLeadAuth()
  return (
    <header className="app-header">
      <Link to="/lead" className="brand" translate="no">
        {APP_NAME}
      </Link>
      <div className="app-header__user">
        <span className="app-header__name">{userName ?? t('header.defaultName')}</span>
        <IconButton icon={IconLogOut} label={t('common.signOut')} text={t('common.signOut')} onClick={() => void signOut()} />
      </div>
    </header>
  )
}
