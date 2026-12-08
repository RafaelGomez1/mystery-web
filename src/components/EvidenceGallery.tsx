import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, type Evidence } from '../api/client'
import { errorMessage } from '../i18n'
import type { SeatRole } from '../seat/seatStore'
import { IconButton } from './IconButton'
import { IconClose, IconFolder, IconZoomIn, IconZoomOut } from './Icons'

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
      <div className="viewer__stage">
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

export function EvidenceGallery({
  investigationId,
  role,
  currentStage,
  onOpenChange,
}: {
  investigationId: string
  /** The seat this screen reads as. */
  role: SeatRole
  currentStage: number
  /** Lets the Display pause its idle return while an evidence is being read. */
  onOpenChange?: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const evidences = useQuery({
    queryKey: ['evidences', investigationId],
    queryFn: () => api.searchEvidences(role, investigationId),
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
  if (evidences.isError) {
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
  const stages = [...new Set([currentStage, ...evidences.data.map((e) => e.stageNumber)])].sort((a, b) => b - a)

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

  return (
    <section className="evidences" aria-labelledby="evidences-title">
      <h3 className="section-title" id="evidences-title">
        {t('evidences.title')}
      </h3>
      {evidences.data.length === 0 ? (
        <p className="panel__muted">{t('evidences.empty')}</p>
      ) : (
        stages.map((n) => {
          const items = evidences.data.filter((e) => e.stageNumber === n)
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
