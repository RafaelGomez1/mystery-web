import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router'
import { api, type CaseSummary, type CatalogueCase } from '../api/client'
import { useCases, useCatalogue } from '../api/hooks'
import { useLeadAuth } from '../auth/useLeadAuth'
import { useStalled } from '../auth/useStalled'
import { errorMessage } from '../i18n'
import { AppHeader } from '../components/AppHeader'
import { CaseCover } from '../components/CaseCover'
import { CaseRoom } from '../components/CaseRoom'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { IconAlert, IconBack, IconClock, IconDifficulty, IconPeople, IconScreen } from '../components/Icons'
import { StatusPanel } from '../components/StatusPanel'
import { facts, formatPrice, paragraphs, type FactKey } from './catalogueFormat'
import { useOpenCase } from './useOpenCase'

const SLOW_MS = 8_000
const ICONS: Record<FactKey, typeof IconClock> = { players: IconPeople, duration: IconClock, difficulty: IconDifficulty }

/** The facts as a filing label: players, duration, difficulty, genre and the case reference. */
function FileLabel({ item, reference }: { item?: CatalogueCase; reference: string }) {
  const { t } = useTranslation()
  const rows = item ? facts(item, t) : []
  return (
    <dl className="ficha-label">
      {rows.map(({ key, label, value }) => {
        const Icon = ICONS[key]
        return (
          <div key={key}>
            <dt className="label">{label}</dt>
            <dd>
              <Icon size={18} />
              {value}
            </dd>
          </div>
        )
      })}
      {item?.genre && (
        <div>
          <dt className="label">{t('catalogue.genre')}</dt>
          <dd>{item.genre}</dd>
        </div>
      )}
      <div className="ficha-label__ref">
        <dt className="label">{t('catalogue.reference')}</dt>
        <dd translate="no">{reference}</dd>
      </div>
    </dl>
  )
}

/** The synopsis on a ruled sheet. On a phone only the first paragraph shows until "Leer más". */
function Synopsis({ text, reference }: { text?: string; reference: string }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const parts = paragraphs(text)
  if (parts.length === 0) return null
  const clamped = !expanded && parts.length > 1
  return (
    <section className={`ficha-sheet${clamped ? ' is-clamped' : ''}`} aria-labelledby="ficha-synopsis">
      <div className="ficha-sheet__head">
        <h2 id="ficha-synopsis">{t('catalogue.synopsis')}</h2>
        <span aria-hidden="true">{t('catalogue.referenceShort', { reference })}</span>
      </div>
      {parts.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {clamped && (
        <button type="button" className="ficha-sheet__more" onClick={() => setExpanded(true)}>
          {t('catalogue.readMore')}
        </button>
      )}
    </section>
  )
}

/** The page of one case: what it is, whether it fits the group, and buying it (or opening it once it is yours). */
function Ficha({ reference, item, owned }: { reference: string; item?: CatalogueCase; owned?: CaseSummary }) {
  const { t, i18n } = useTranslation()
  const { getTokens } = useLeadAuth()
  const queryClient = useQueryClient()
  const open = useOpenCase()
  const openButton = useRef<HTMLButtonElement>(null)
  const [confirming, setConfirming] = useState(false)
  // Set when a purchase lands: focus moves to "Abrir expediente" once the dialog has closed (a modal blocks it before).
  const focusOpen = useRef(false)

  const buy = useMutation({
    mutationFn: async () => api.createCase((await getTokens()).accessToken, reference),
    // Stay "Comprando…" until Mis casos has the copy, so the page can show its purchase date and open it.
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['cases'] })
      focusOpen.current = true
      setConfirming(false)
    },
    onError: () => setConfirming(false),
  })

  const title = item?.title ?? owned?.title ?? reference
  const caseId = owned?.id ?? buy.data?.id
  // Children's effects run first, so the dialog has closed (and handed focus back) before this moves it on.
  useEffect(() => {
    if (!focusOpen.current || confirming || !openButton.current) return
    focusOpen.current = false
    openButton.current.focus()
  }, [confirming, caseId])
  const bought = buy.isSuccess
  const price = item ? formatPrice(item.price, i18n.language) : undefined
  const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(i18n.language, options).format(new Date(iso))

  return (
    <main className="lead-page ficha-page" id="main">
      <Link className="ficha-back" to="/lead/catalogo">
        <IconBack size={20} />
        {t('catalogue.back')}
      </Link>
      <article className="ficha">
        <header className="ficha__head">
          <span className="rule-red" aria-hidden="true" />
          <h1 className="display">{title}</h1>
          {item?.genre && <p className="ficha__genre">{item.genre}</p>}
        </header>

        <div className="ficha__side">
          <CaseCover title={title} url={item?.coverUrl ?? owned?.coverUrl} eager className="ficha__cover">
            {bought && (
              <span className="ficha__stamp" aria-hidden="true">
                {t('catalogue.stamp')}
                <small>
                  {day(owned?.purchasedAt ?? new Date(buy.submittedAt).toISOString(), {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  }).replaceAll('/', '·')}
                </small>
              </span>
            )}
          </CaseCover>
          <FileLabel item={item} reference={reference} />
        </div>

        <div className="ficha__main">
          <Synopsis text={item?.synopsis} reference={reference} />
          <p className="ficha__room">
            <IconScreen size={20} />
            {t('catalogue.roomLine')}
          </p>

          {caseId ? (
            <div className="ficha-buy ficha-buy--owned">
              <div className="ficha-buy__owned">
                <strong>{t('catalogue.owned')}</strong>
                {owned && <span>{t('catalogue.ownedSince', { date: day(owned.purchasedAt, { dateStyle: 'long' }) })}</span>}
              </div>
              <button
                ref={openButton}
                type="button"
                className="btn btn--primary"
                disabled={open.isPending}
                onClick={() => open.mutate(caseId)}
              >
                {open.isPending ? t('cases.opening') : t('cases.open')}
              </button>
            </div>
          ) : (
            item && (
              <div className="ficha-buy">
                <div className="ficha-buy__price">
                  <span className="label">{t('catalogue.price')}</span>
                  <span className="cat-price">{price}</span>
                </div>
                <button type="button" className="btn btn--primary" onClick={() => setConfirming(true)}>
                  {t('catalogue.buy')}
                </button>
              </div>
            )
          )}
          <p className="sr-only" role="status">
            {bought ? t('catalogue.bought') : ''}
          </p>

          {(buy.isError || open.isError) && (
            <div className="notice ficha__notice" role="alert">
              <IconAlert size={20} />
              <div>
                <strong>{buy.isError ? t('catalogue.buyFailedTitle') : t('cases.openFailedTitle')}</strong>
                <span>{errorMessage(buy.isError ? buy.error : open.error)}</span>
              </div>
            </div>
          )}
        </div>
      </article>

      {item && (
        <ConfirmDialog
          open={confirming}
          className="purchase"
          title={t('catalogue.confirmTitle')}
          confirmLabel={t('catalogue.confirmButton', { price })}
          busy={buy.isPending}
          busyLabel={t('catalogue.buying')}
          onConfirm={() => buy.mutate()}
          onCancel={() => setConfirming(false)}
        >
          <div className="purchase__item">
            <CaseCover title={title} url={item.coverUrl} />
            <strong>{title}</strong>
            <span className="cat-price">{price}</span>
          </div>
          <p>{t('catalogue.confirmText')}</p>
        </ConfirmDialog>
      )}
    </main>
  )
}

/** `/lead/catalogo/:caseReference`. A case the Lead owns that has left the catalogue still has a page to open it from. */
export default function CatalogueCase() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { caseReference = '' } = useParams()
  const catalogue = useCatalogue()
  const cases = useCases()
  const pending = catalogue.isPending || cases.isPending
  const slow = useStalled(pending, SLOW_MS)

  // A new case page starts at the top, not at the catalogue's scroll position.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [caseReference])

  const item = catalogue.data?.find((c) => c.caseReference === caseReference)
  const owned = cases.data?.find((c) => c.caseReference === caseReference)

  const withHeader = (panel: ReactElement) => (
    <CaseRoom>
      <AppHeader tabBar={false} />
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
  if (!item && !owned) {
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
    return withHeader(
      <StatusPanel
        lead
        tone="empty"
        title={t('catalogue.notFoundTitle')}
        text={t('catalogue.notFoundText')}
        actions={[{ label: t('catalogue.backToCatalogue'), onClick: () => navigate('/lead/catalogo') }]}
      />,
    )
  }

  return (
    <CaseRoom>
      <AppHeader tabBar={false} />
      <Ficha key={caseReference} reference={caseReference} item={item} owned={owned} />
    </CaseRoom>
  )
}
