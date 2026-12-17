import { useTranslation } from 'react-i18next'

/**
 * The revealed solution of the current stage, as a case-file card: the answer and, when there is one, how it is
 * reached. The API never sends a detective the solution of the last stage, so there is no sealed state.
 */
export function SolutionCard({ solution, walkthrough, fresh }: { solution: string; walkthrough?: string; fresh: boolean }) {
  const { t } = useTranslation()
  return (
    <section className="section files-wrap solution" aria-labelledby="solution-title">
      <div className="files">
        <div className={`file is-open${fresh ? ' is-new' : ''}`}>
          <h2 className="file__tab" id="solution-title">
            {t('actions.solution')}
            {fresh && <span className="file__state"> · {t('detective.hints.fresh')}</span>}
          </h2>
          <div className="file__body">
            <p className="file__answer">{solution}</p>
            {walkthrough && <p className="file__text">{walkthrough}</p>}
          </div>
        </div>
      </div>
    </section>
  )
}
