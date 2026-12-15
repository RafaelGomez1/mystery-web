import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Evidence } from '../api/client'
import { SIGNED_URL_REFRESH_MS } from '../config'
import { errorMessage } from '../i18n'
import type { SeatRole } from '../seat/seatStore'
import { DocumentViewer } from './DocumentViewer'
import { IconButton } from './IconButton'
import { IconClose, IconFolder, IconZoomIn, IconZoomOut } from './Icons'

/** The Display's viewer: buttons and arrows only, for a TV remote. Lead and Detective use `DocumentViewer`. */
function EvidenceViewer({ evidence, onClose }: { evidence?: Evidence; onClose: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (evidence && !dialog.open) dialog.showModal()
    if (!evidence && dialog.open) dialog.close()
  }, [evidence])

  return (
    <dialog
      ref={ref}
      className="viewer"
      aria-label={evidence?.name}
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog itself, outside its box.
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom
        if (outside) onClose()
      }}
    >
      <div className="viewer__bar">
        <p className="viewer__name">{evidence?.name}</p>
        <div className="viewer__zoom" role="group" aria-label={t('evidences.zoom')}>
          <IconButton
            icon={IconZoomOut}
            variant="secondary"
            label={t('evidences.zoomOut')}
            disabled={zoom <= 1}
            onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
          />
          <IconButton
            icon={IconZoomIn}
            variant="secondary"
            label={t('evidences.zoomIn')}
            disabled={zoom >= 4}
            onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
          />
        </div>
        <IconButton icon={IconClose} variant="primary" label={t('common.close')} onClick={onClose} />
      </div>
      {/* Focusable so arrows can pan a zoomed document. */}
      <div className="viewer__stage" tabIndex={0} role="group" aria-label={evidence?.name}>
        {evidence && (
          <img
            className="viewer__img"
            src={evidence.documentUrl}
            alt={evidence.name}
            style={{ width: `${zoom * 100}%` }}
          />
        )}
      </div>
    </dialog>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Stage order, then API order: a document keeps its number when later stages unlock. */
const numberDocuments = (evidences: Evidence[]) =>
  new Map(
    evidences
      .map((e, i) => ({ e, i }))
      .sort((a, b) => a.e.stageNumber - b.e.stageNumber || a.i - b.i)
      .map(({ e }, n) => [e.id, pad(n + 1)]),
  )

/** Lead and Detective: one strip per stage that has documents, plus the current one (newest first), with document cards numbered across the whole case. */
function EvidenceFiles({
  evidences,
  numbers,
  stages,
  currentStage,
  broken,
  onImageError,
  onOpen,
}: {
  evidences: Evidence[]
  numbers: Map<string, string>
  stages: number[]
  currentStage: number
  broken: Set<string>
  onImageError: (id: string) => void
  onOpen: (e: Evidence) => void
}) {
  const { t } = useTranslation()
  return stages.map((n) => {
    const items = evidences.filter((e) => e.stageNumber === n)
    const titleId = `evidence-stage-${n}`
    return (
      <section className="docs-stage" key={n} aria-labelledby={titleId}>
        <div className="strip">
          <h3 id={titleId}>
            {t('evidences.stripStage', { n: pad(n) })}
            {n === currentStage && <span className="strip__now">{t('evidences.stripCurrent')}</span>}
          </h3>
          <span className="strip__line" aria-hidden="true" />
          <p className="label">{t('evidences.docCount', { count: items.length })}</p>
        </div>
        {items.length === 0 ? (
          <div className="docs-empty">
            <IconFolder size={32} />
            <p>{t('evidences.empty')}</p>
          </div>
        ) : (
          <ul className="docs">
            {items.map((e) => (
              <li key={e.id}>
                <button type="button" className="doc" onClick={() => onOpen(e)}>
                  <span className="doc__tab">
                    {t('evidences.docTab', { n: numbers.get(e.id) })}
                  </span>{' '}
                  <span className="doc__frame">
                    {broken.has(e.id) ? (
                      <span className="doc__broken">
                        <IconFolder size={32} />
                        {t('evidences.broken')}
                      </span>
                    ) : (
                      <img src={e.documentUrl} alt="" width={300} height={400} loading="lazy" onError={() => onImageError(e.id)} />
                    )}
                  </span>
                  <span className="doc__name">{e.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  })
}

export function EvidenceGallery({
  investigationId,
  role,
  currentStage,
  onOpenChange,
  variant = 'gallery',
}: {
  investigationId: string
  /** The seat this screen reads as. */
  role: SeatRole
  currentStage: number
  /** Lets the Display pause its idle return while an evidence is being read. */
  onOpenChange?: (open: boolean) => void
  /** Lead and Detective: numbered document cards in stage strips and a touch viewer. The Display keeps the plain gallery. */
  variant?: 'gallery' | 'files'
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const evidences = useQuery({
    queryKey: ['evidences', investigationId],
    queryFn: () => api.searchEvidences(role, investigationId),
    // Every read signs the URLs again, so a refetch downloads every document again. Keep the list while the URLs are
    // good (they last 4 hours); a new stage invalidates it.
    staleTime: SIGNED_URL_REFRESH_MS,
    gcTime: SIGNED_URL_REFRESH_MS,
    refetchInterval: SIGNED_URL_REFRESH_MS,
  })
  const [open, setOpen] = useState<Evidence>()
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const refetched = useRef(false)

  useEffect(() => {
    onOpenChange?.(open !== undefined)
    return () => onOpenChange?.(false)
  }, [open, onOpenChange])

  // A signed URL that fails to load: refetch once (new signatures), then show the placeholder.
  const onImageError = (id: string) => {
    if (!refetched.current) {
      refetched.current = true
      void queryClient.invalidateQueries({ queryKey: ['evidences', investigationId] })
    } else {
      setBroken((prev) => new Set(prev).add(id))
    }
  }

  if (evidences.isPending) return <p className="panel__muted">{t('evidences.loading')}</p>
  const list = evidences.data
  // A failed refresh must not take away the document being read: its viewer says what went wrong.
  if (!list || (evidences.isError && !open)) {
    return (
      <div className="notice" role="alert">
        <span>{errorMessage(evidences.error)}</span>
        <button type="button" className="btn btn--secondary" onClick={() => void evidences.refetch()}>
          {t('common.retry')}
        </button>
      </div>
    )
  }

  // Every unlocked stage, newest (current) first. The current stage always has a group, even when empty.
  const stages = [...new Set([currentStage, ...list.map((e) => e.stageNumber)])].sort((a, b) => b - a)

  const card = (e: Evidence) => (
    <li key={e.id}>
      <button type="button" className="evidence" onClick={() => setOpen(e)}>
        <span className="evidence__thumb">
          {broken.has(e.id) ? (
            <span className="evidence__broken">
              <IconFolder size={28} />
              {t('evidences.broken')}
            </span>
          ) : (
            <img src={e.documentUrl} alt="" width={400} height={300} loading="lazy" onError={() => onImageError(e.id)} />
          )}
        </span>
        <span className="evidence__name">{e.name}</span>
      </button>
    </li>
  )

  if (variant === 'files') {
    const numbers = numberDocuments(list)
    // By id, not the opened object: a retry signs the URL again.
    const shown = open && (list.find((e) => e.id === open.id) ?? open)
    const retry = () => {
      setBroken((prev) => new Set([...prev].filter((id) => id !== open?.id)))
      return evidences.refetch()
    }
    return (
      <section className="evidences evidences--files" aria-label={t('evidences.title')}>
        <EvidenceFiles
          evidences={list}
          numbers={numbers}
          stages={stages}
          currentStage={currentStage}
          broken={broken}
          onImageError={onImageError}
          onOpen={setOpen}
        />
        {shown && <DocumentViewer key={shown.id} evidence={shown} number={numbers.get(shown.id) ?? ''} onRetry={retry} onClose={() => setOpen(undefined)} />}
      </section>
    )
  }

  return (
    <section className="evidences" aria-labelledby="evidences-title">
      <h3 className="section-title" id="evidences-title">
        {t('evidences.title')}
      </h3>
      {list.length === 0 ? (
        <p className="panel__muted">{t('evidences.empty')}</p>
      ) : (
        stages.map((n) => {
          const items = list.filter((e) => e.stageNumber === n)
          return (
            <div className="evidence-group" key={n}>
              <h4 className="evidence-group__title">
                {n === currentStage ? t('evidences.stageCurrent', { n }) : t('evidences.stage', { n })}
              </h4>
              {items.length === 0 ? (
                <p className="panel__muted">{t('evidences.emptyStage')}</p>
              ) : (
                <ul className="evidence-grid">{items.map(card)}</ul>
              )}
            </div>
          )
        })
      )}
      <EvidenceViewer evidence={open} onClose={() => setOpen(undefined)} />
    </section>
  )
}
