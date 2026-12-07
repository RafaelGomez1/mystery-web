import { useTranslation } from 'react-i18next'
import { MAX_ATTEMPTS } from './accusationModel'

/** Three marks for the three accusations: brass while available, struck through once spent. */
export function AttemptPips({ left }: { left: number }) {
  const { t } = useTranslation()
  return (
    <div className="pips" role="group" aria-label={t('accusation.attemptsLabel')}>
      <span className="pips__row" role="img" aria-label={t('accuse.attempts', { count: left })}>
        {Array.from({ length: MAX_ATTEMPTS }, (_, i) => (
          <span key={i} className={`pips__pip${i < left ? '' : ' is-used'}`} data-state={i < left ? 'left' : 'used'} />
        ))}
      </span>
      <span className="pips__text">{t('accuse.attempts', { count: left })}</span>
    </div>
  )
}
