import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { AppHeader } from './AppHeader'

export function LeadLayout() {
  const { t } = useTranslation()
  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <AppHeader />
      <Outlet />
    </div>
  )
}
