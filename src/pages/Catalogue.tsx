import { useMemo, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useCases, useCatalogue } from '../api/hooks'
import { useStalled } from '../auth/useStalled'
import { errorMessage } from '../i18n'
import { AppHeader } from '../components/AppHeader'
import { CaseRoom } from '../components/CaseRoom'
import { StatusPanel } from '../components/StatusPanel'
import { CatalogueFolder } from './CatalogueFolder'

/** How long the catalogue may load before offering a retry. */
const SLOW_MS = 8_000

/** The live catalogue, for the signed-in Lead to choose the next case. Cases they own read "En tu archivo". */
export default function Catalogue() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const catalogue = useCatalogue()
  const cases = useCases()
  // Both queries run in parallel; the owned marks wait for the cases so a price does not flip to "En tu archivo".
  const pending = catalogue.isPending || cases.isPending
  const slow = useStalled(pending, SLOW_MS)
  const owned = useMemo(() => new Set(cases.data?.map((c) => c.caseReference)), [cases.data])

  const withHeader = (panel: ReactElement) => (
    <CaseRoom>
      <AppHeader />
      {panel}
    </CaseRoom>
  )

  if (pending) {
    return withHeader(
      <StatusPanel
        lead
        tone="loading"
        title={t('catalogue.loadingTitle')}
        text={slow ? t('cases.slowText') : undefined}
        actions={
          slow ? [{ label: t('common.retry'), variant: 'secondary', onClick: () => void catalogue.refetch() }] : undefined
        }
      />,
    )
  }
  if (catalogue.isError) {
    return withHeader(
      <StatusPanel
        lead
        tone="error"
        title={t('catalogue.errorTitle')}
        text={errorMessage(catalogue.error)}
        actions={[{ label: t('common.retry'), onClick: () => void catalogue.refetch() }]}
      />,
    )
  }
  if (catalogue.data.length === 0) {
    return withHeader(
      <StatusPanel
        lead
        tone="empty"
        title={t('catalogue.emptyTitle')}
        text={t('catalogue.emptyText')}
        actions={[{ label: t('catalogue.backToCases'), variant: 'secondary', onClick: () => navigate('/lead') }]}
      />,
    )
  }

  return (
    <CaseRoom>
      <AppHeader />
      <main className="lead-page" id="main">
        <header className="case-head">
          <div>
            <span className="rule-red" aria-hidden="true" />
            <h1 className="display">{t('catalogue.title')}</h1>
            <p className="challenge">{t('catalogue.lead')}</p>
          </div>
          <p className="case-index">
            <strong>{String(catalogue.data.length).padStart(2, '0')}</strong>
            <span className="label">{t('catalogue.indexLabel', { count: catalogue.data.length })}</span>
          </p>
        </header>
        <ul className="cat-shelf">
          {catalogue.data.map((item, index) => (
            <CatalogueFolder key={item.id} item={item} owned={owned.has(item.caseReference)} eager={index < 2} />
          ))}
        </ul>
      </main>
    </CaseRoom>
  )
}
