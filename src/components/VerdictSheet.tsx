import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { vibrate } from '../accusation/vibrate'
import type { Character } from '../api/client'

/**
 * The Lead's moment when the case ends: solved (with the culprit's portrait) or unsolved (the room screen tells who).
 * It never blocks the closed-case screen behind it and vibrates once where the device can.
 */
export function VerdictSheet({ kind, culprit, onDismiss }: { kind: 'solved' | 'exhausted'; culprit?: Character; onDismiss: () => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const solved = kind === 'solved'

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    vibrate(solved ? 'solved' : 'wrong')
  }, [solved])

  return (
    <dialog ref={ref} className="verdict" aria-labelledby="verdict-title" onClose={onDismiss} onCancel={onDismiss}>
      <p className={`stamp verdict__stamp${solved ? '' : ' verdict__stamp--muted'}`} id="verdict-title">
        {t(solved ? 'accusation.solved' : 'accusation.unsolved')}
      </p>
      {solved && culprit && (
        <div className="verdict__who">
          <img src={culprit.imageUrl} alt="" width={200} height={260} />
          <p className="verdict__name">{culprit.name}</p>
        </div>
      )}
      <p className="verdict__text">{t(solved ? 'accusation.leadSolvedText' : 'accusation.leadUnsolvedText')}</p>
      <button type="button" className="btn btn--primary" onClick={onDismiss}>
        {t('accusation.close')}
      </button>
    </dialog>
  )
}
