import { useMemo, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import type { CatalogueCase } from '../api/client'
import { useCases, useCatalogue } from '../api/hooks'
import { useStalled } from '../auth/useStalled'
import { errorMessage } from '../i18n'
import { AppHeader } from '../components/AppHeader'
import { CaseCover } from '../components/CaseCover'
import { CaseRoom } from '../components/CaseRoom'
import { IconCheck, IconNext } from '../components/Icons'
import { StatusPanel } from '../components/StatusPanel'
import { CaseFacts } from './CaseFacts'
import { formatPrice, genreLabel } from './catalogueFormat'

/** How long the catalogue may load before offering a retry. */
const SLOW_MS = 8_000

/** One case on the shelf: the folder opens its page (the title link stretches over the whole folder). */
function CatalogueFolder({ item, owned, eager }: { item: CatalogueCase; owned: boolean; eager: boolean }) {
  const { t, i18n } = useTranslation()
  return (
    <li className={`cat-folder${item.genre ? '' : ' cat-folder--untabbed'}`}>
      {item.genre && <span className="cat-folder__tab">{genreLabel(item.genre, t)}</span>}
      <CaseCover title={item.title} url={item.coverUrl} eager={eager} />
      <div className="cat-folder__body">
        <h2 className="cat-folder__title">
          <Link className="cat-folder__link" to={`/lead/catalogo/${encodeURIComponent(item.id)}`}>
            {item.title}
          </Link>
        </h2>
        <CaseFacts item={item} />
        <div className="cat-folder__ticket">
          {owned ? (
            <span className="cat-owned">
              <IconCheck size={16} />
              {t('catalogue.owned')}
            </span>
          ) : (
            <span className="cat-price">
              <span className="sr-only">{t('catalogue.price')}: </span>
              {formatPrice(item.price, i18n.language)}
            </span>
          )}
          <span className="cat-folder__go" aria-hidden="true">
            <span>{t('catalogue.details')}</span>
            <IconNext size={18} />
          </span>
        </div>
      </div>
    </li>
  )
}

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
