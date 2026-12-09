import { useTranslation } from 'react-i18next'
import type { StageHint } from '../api/client'
import { IconFolder } from '../components/Icons'

/**
 * The hints the lead has revealed, as the Lead's case-file cards. The API sends a detective only revealed hints and
 * leaves `revealed` out, so every hint received is shown; only an explicit `false` is dropped. Never a total: a
 * detective cannot know how many exist.
 */
export function HintCards({ hints, freshNumber }: { hints: StageHint[]; freshNumber?: number }) {
  const { t } = useTranslation()
  const shown = hints.filter((h) => h.revealed !== false)
  return (
    <section className="section files-wrap" aria-labelledby="hints-title">
      <div className="files-head">
        <h2 className="title" id="hints-title">
          {t('hints.title')}
        </h2>
        <p className="label">{t('detective.hints.count', { count: shown.length })}</p>
      </div>
      {shown.length === 0 ? (
        <div className="docs-empty">
          <IconFolder size={32} />
          <p>{t('hints.noneRevealed')}</p>
        </div>
      ) : (
        <ol className="files">
          {shown.map((h) => (
            <li className={`file is-open${h.number === freshNumber ? ' is-new' : ''}`} key={h.id}>
              <h3 className="file__tab">
                {t('hints.n', { n: h.number })}
                {h.number === freshNumber && <span className="file__state"> · {t('detective.hints.fresh')}</span>}
              </h3>
              <div className="file__body">
                <p className="file__text">{h.text}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
