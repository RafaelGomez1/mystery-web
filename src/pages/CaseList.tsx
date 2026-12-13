import { useId, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { CaseSummary } from '../api/client'
import { useCases, useCatalogue } from '../api/hooks'
import { useStalled } from '../auth/useStalled'
import { errorMessage } from '../i18n'
import { AppHeader } from '../components/AppHeader'
import { CaseCover } from '../components/CaseCover'
import { CaseRoom } from '../components/CaseRoom'
import { IconCatalogue, IconPlus } from '../components/Icons'
import { StatusPanel } from '../components/StatusPanel'
import { CatalogueFolder } from './CatalogueFolder'
import { useOpenCase } from './useOpenCase'

/** How long the case list may load before offering a retry. */
const SLOW_MS = 8_000
/** Catalogue cases shown on the empty case list (the phone layout shows the first two). */
const TEASER_SIZE = 3

/**
 * The case list with nothing filed: an empty folder slot, then a few cases from the catalogue so a new Lead can pick
 * one here. Without catalogue cases to show (still loading, failed or empty) the slot carries the way to the catalogue.
 */
function EmptyArchive({ catalogue }: { catalogue: ReturnType<typeof useCatalogue> }) {
  const { t } = useTranslation()
  const titleId = useId()
  const shelf = catalogue.data?.slice(0, TEASER_SIZE) ?? []
  const browse = (
    <Link className="btn btn--primary" to="/lead/catalogo">
      {t('cases.browseCatalogue')}
    </Link>
  )
  return (
    <>
      <div className="empty-slot">
        <span className="empty-slot__tab" aria-hidden="true">
          {t('cases.number', { number: '001' })}
        </span>
        <div className="empty-slot__body">
          <span className="empty-slot__frame" aria-hidden="true">
            <IconPlus size={22} />
          </span>
          <div>
            <p className="empty-slot__title">{t('cases.emptySlotTitle')}</p>
            <p className="empty-slot__text">{t('cases.emptySlotText')}</p>
          </div>
          {shelf.length === 0 && !catalogue.isPending && browse}
        </div>
      </div>
      {shelf.length > 0 && (
        <section className="teaser" aria-labelledby={titleId}>
          <h2 className="teaser__title" id={titleId}>
            {t('cases.teaserTitle')}
          </h2>
          <ul className="cat-shelf">
            {shelf.map((item, index) => (
              <CatalogueFolder key={item.id} item={item} eager={index < 2} headingLevel={3} />
            ))}
            <li className="shelf-more">
              <IconCatalogue size={28} />
              <p>{t('cases.teaserMore', { count: catalogue.data?.length ?? 0 })}</p>
              {browse}
            </li>
          </ul>
        </section>
      )}
    </>
  )
}

function CaseCard({
  item,
  position,
  busy,
  disabled,
  primary,
  error,
  onOpen,
}: {
  item: CaseSummary
  /** 1-based place in the list: the folder tab reads "Caso Nº 001". */
  position: number
  primary: boolean
  busy: boolean
  disabled: boolean
  /** Why opening this case failed: shown on the card the Lead just tapped. */
  error?: unknown
  onOpen: () => void
}) {
  const { t, i18n } = useTranslation()
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(item.purchasedAt))
  return (
    <li className="case" aria-busy={busy || undefined}>
      <span className="case__tab">{t('cases.number', { number: String(position).padStart(3, '0') })}</span>
      <CaseCover title={item.title} url={item.coverUrl} eager={position === 1} />
      <div className="case__body">
        <h2 className="case__title">{item.title}</h2>
        <dl className="meta">
          <div>
            <dt className="label">{t('cases.purchasedLabel')}</dt>
            <dd>{date}</dd>
          </div>
        </dl>
        {error !== undefined && (
          <div className="notice" role="alert">
            <strong>{t('cases.openFailedTitle')}</strong>
            <span>{errorMessage(error)}</span>
          </div>
        )}
      </div>
      <div className="case__actions">
        <button
          type="button"
          className={`btn btn--${primary ? 'primary' : 'secondary'}`}
          onClick={onOpen}
          disabled={disabled}
          aria-label={`${t('cases.open')}: ${item.title}`}
        >
          {busy ? t('cases.opening') : t('cases.open')}
        </button>
        <Link
          className="case__details"
          to={`/lead/catalogo/${encodeURIComponent(item.catalogueCaseId)}`}
          aria-label={t('cases.detailsLabel', { title: item.title })}
        >
          {t('cases.details')}
        </Link>
      </div>
    </li>
  )
}

export default function CaseList() {
  const { t } = useTranslation()
  const cases = useCases()
  // Fetched alongside the cases, not after them: an empty list shows catalogue cases, and the Catálogo tab reuses it.
  const catalogue = useCatalogue()
  const slow = useStalled(cases.isPending, SLOW_MS)
  const open = useOpenCase()

  const withHeader = (panel: ReactElement) => (
    <CaseRoom>
      <AppHeader />
      {panel}
    </CaseRoom>
  )

  if (cases.isPending) {
    return withHeader(
      <StatusPanel
        lead
        tone="loading"
        title={t('cases.loadingTitle')}
        text={slow ? t('cases.slowText') : undefined}
        actions={slow ? [{ label: t('common.retry'), variant: 'secondary', onClick: () => void cases.refetch() }] : undefined}
      />,
    )
  }
  if (cases.isError) {
    return withHeader(
      <StatusPanel
        lead
        tone="error"
        title={t('cases.errorTitle')}
        text={errorMessage(cases.error)}
        actions={[{ label: t('common.retry'), onClick: () => void cases.refetch() }]}
      />,
    )
  }
  const empty = cases.data.length === 0

  return (
    <CaseRoom>
      <AppHeader />
      <main className="lead-page" id="main">
        <header className="case-head">
          <div>
            <span className="rule-red" aria-hidden="true" />
            <h1 className="display">{t('cases.title')}</h1>
            <p className="challenge">{t(empty ? 'cases.emptyLead' : 'cases.lead')}</p>
          </div>
          <p className={`case-index${empty ? ' case-index--empty' : ''}`}>
            <strong>{String(cases.data.length).padStart(2, '0')}</strong>
            <span className="label">{t('cases.indexLabel', { count: cases.data.length })}</span>
          </p>
        </header>
        {empty ? (
          <EmptyArchive catalogue={catalogue} />
        ) : (
          <ul className="cases">
            {cases.data.map((item, index) => (
              <CaseCard
                key={item.id}
                item={item}
                position={index + 1}
                busy={open.isPending && open.variables === item.id}
                disabled={open.isPending}
                primary={cases.data.length === 1}
                error={open.isError && open.variables === item.id ? open.error : undefined}
                onOpen={() => open.mutate(item.id)}
              />
            ))}
          </ul>
        )}
      </main>
    </CaseRoom>
  )
}
