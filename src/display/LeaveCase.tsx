import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ConfirmDialog } from '../components/ConfirmDialog'

type Props = {
  /** Something lies over the wall (the sound question): the button does not take focus from under it. */
  covered: boolean
  /** The solution was on screen: the warning says it goes with the case. */
  solution: boolean
  onLeave: () => void
}

/** The way off a finished case. Leaving cannot be undone, so it asks first; the remote rests on the button. */
export function LeaveCase({ covered, solution, onLeave }: Props) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!covered) button.current?.focus()
  }, [covered])

  return (
    <>
      <button ref={button} type="button" className="btn btn--secondary band__leave" onClick={() => setAsking(true)}>
        {t('display.leave.action')}
      </button>
      <ConfirmDialog open={asking} title={t('display.leave.title')} confirmLabel={t('display.leave.confirm')} onConfirm={onLeave} onCancel={() => setAsking(false)}>
        <p>{t(solution ? 'display.leave.text' : 'display.leave.textClosed')}</p>
      </ConfirmDialog>
    </>
  )
}
