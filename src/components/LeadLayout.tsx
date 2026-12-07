import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'

/** Shell of every Lead route. Each page brings its own header: the case list a plain one, the desk its rail. */
export function LeadLayout() {
  const { t } = useTranslation()
  return (
    <div className="shell lead">
      <a className="skip-link" href="#main">
        {t('common.skipToContent')}
      </a>
      <Outlet />
    </div>
  )
}
