import { useTranslation } from 'react-i18next'
import type { CurrentStage } from '../api/client'

export function HintsIndicator({ stage }: { stage: CurrentStage }) {
  const { t } = useTranslation()
  const hints = stage.hints ?? []
  const revealed = hints.filter((h) => h.revealed)
  if (hints.length === 0) return <p className="panel__muted">{t('hints.none')}</p>
  return (
    <section className="hints" aria-labelledby="hints-title">
      <h3 className="section-title" id="hints-title">
        {t('hints.title')}
      </h3>
      <p className="hints__count" aria-live="polite">
        {t('hints.count', { revealed: revealed.length, total: hints.length })}
      </p>
      {revealed.length === 0 ? (
        <p className="panel__muted">{t('hints.noneRevealed')}</p>
      ) : (
        <ol className="hints__list">
          {revealed.map((h) => (
            <li className="hint-note" key={h.id}>
              <span className="hint-note__n">{t('hints.n', { n: h.number })}</span>
              {h.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
