import { useTranslation } from 'react-i18next'
import { StatusPanel } from '../components/StatusPanel'

export default function Join() {
  const { t } = useTranslation()
  return <StatusPanel tone="empty" title={t('join.title')} text={t('join.text')} />
}
