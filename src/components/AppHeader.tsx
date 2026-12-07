import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useLeadAuth } from '../auth/useLeadAuth'
import { APP_NAME } from '../config'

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
        <button type="button" className="btn btn--ghost" onClick={() => void signOut()}>
          {t('common.signOut')}
        </button>
      </div>
    </header>
  )
}
