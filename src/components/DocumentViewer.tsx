import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Evidence } from '../api/client'
import { IconButton } from './IconButton'
import { IconClose, IconFit, IconFolder, IconZoomIn, IconZoomOut } from './Icons'
import { createPanZoom, type PanZoom, type ZoomLevel } from './panZoom'

/** Wait for the fingers to rest before a screen reader hears the new zoom. */
const ANNOUNCE_MS = 500

/**
 * One document, whole, on the Lead's and the detectives' own screens: pinch, drag and double tap on a phone (full
 * screen, zoom under the thumb), trackpad, mouse and keys on a laptop. Mount it to open it; `onClose` unmounts it.
 * The Display keeps the plain viewer in EvidenceGallery, which a TV remote can drive.
 */
export function DocumentViewer({
  evidence,
  number,
  onRetry,
  onClose,
}: {
  evidence: Evidence
  /** "03": the document's number in the whole case. */
  number: string
  /** Asks for the document again (its signed URL may have expired). */
  onRetry: () => Promise<unknown>
  onClose: () => void
}) {
  const { t } = useTranslation()
  const nameId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const panZoom = useRef<PanZoom>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'retrying'>('loading')
  const [zoom, setZoom] = useState<ZoomLevel>({ percent: 100, atMin: true, atMax: false })
  const [announced, setAnnounced] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    const stage = stageRef.current
    if (!dialog || !stage) return
    if (!dialog.open) dialog.showModal()
    stage.focus({ preventScroll: true })
    const engine = createPanZoom(stage, () => imgRef.current, setZoom)
    panZoom.current = engine
    // The document may already be here: its card showed it.
    const img = imgRef.current
    if (img?.complete && img.naturalWidth) engine.load({ w: img.naturalWidth, h: img.naturalHeight })
    // iOS Safari would magnify the whole page with a pinch that starts on the bars.
    const keep = (e: Event) => e.preventDefault()
    dialog.addEventListener('gesturestart', keep)
    return () => {
      dialog.removeEventListener('gesturestart', keep)
      engine.destroy()
    }
  }, [])

  const ready = status === 'ready'
  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => setAnnounced(t('evidences.zoomLevel', { percent: zoom.percent })), ANNOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [ready, zoom.percent, t])

  // Through the dialog, so the browser gives the focus back to the card.
  const close = () => dialogRef.current?.close()
  const retry = async () => {
    setStatus('retrying')
    stageRef.current?.focus({ preventScroll: true })
    await onRetry()
    setStatus('loading')
  }

  return (
    <dialog
      ref={dialogRef}
      className="docview"
      aria-labelledby={nameId}
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog itself, outside its box.
        if (e.target !== e.currentTarget) return
        const box = e.currentTarget.getBoundingClientRect()
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
      }}
    >
      <header className="docview__top">
        <p className="docview__title">
          <span className="docview__doc">{t('evidences.docTab', { n: number })}</span>
          <span className="docview__name" id={nameId}>
            {evidence.name}
          </span>
        </p>
        <IconButton icon={IconClose} variant="primary" label={t('common.close')} wrapClassName="docview__close" onClick={close} />
      </header>
      <div ref={stageRef} className="docview__stage" tabIndex={0} role="group" aria-label={t('evidences.stageLabel')}>
        {(status === 'loading' || ready) && (
          <img
            ref={imgRef}
            className={ready ? 'docview__img' : 'docview__img is-loading'}
            src={evidence.documentUrl}
            alt={evidence.name}
            draggable={false}
            onLoad={(e) => {
              panZoom.current?.load({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })
              setStatus('ready')
            }}
            onError={() => setStatus('failed')}
          />
        )}
        {!ready && (
          <div className="docview__note" role="status">
            {status === 'failed' ? (
              <>
                <IconFolder size={40} />
                <p>{t('evidences.broken')}</p>
                <button type="button" className="btn btn--secondary" onClick={() => void retry()}>
                  {t('common.retry')}
                </button>
              </>
            ) : (
              <p>{t('evidences.loading')}</p>
            )}
          </div>
        )}
      </div>
      <div className="docview__tools" role="group" aria-label={t('evidences.zoom')}>
        <IconButton icon={IconZoomOut} variant="secondary" tipAlign="start" label={t('evidences.zoomOut')} disabled={!ready || zoom.atMin} onClick={() => panZoom.current?.zoomOut()} />
        <span className="docview__percent" aria-hidden="true">
          {ready ? `${zoom.percent}%` : '–'}
        </span>
        <IconButton icon={IconZoomIn} variant="secondary" tipAlign="start" label={t('evidences.zoomIn')} disabled={!ready || zoom.atMax} onClick={() => panZoom.current?.zoomIn()} />
        <IconButton
          icon={IconFit}
          variant="secondary"
          label={t('evidences.zoomFit')}
          text={t('evidences.zoomFit')}
          wrapClassName="docview__fit"
          disabled={!ready || zoom.atMin}
          onClick={() => panZoom.current?.showAll()}
        />
        <span className="sr-only" role="status">
          {announced}
        </span>
      </div>
    </dialog>
  )
}
