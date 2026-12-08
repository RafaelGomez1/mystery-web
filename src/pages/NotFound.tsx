import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { StatusPanel } from '../components/StatusPanel'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <StatusPanel lead tone="empty" title={t('notFound.title')} text={t('notFound.text')}>
      <Link className="btn btn--primary" to="/lead">
        {t('notFound.home')}
      </Link>
    </StatusPanel>
  )
}
