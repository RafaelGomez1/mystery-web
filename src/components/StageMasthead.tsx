/** The stage's masthead, the same on the Lead's Investigación and the Detective's Evidencias: title, a mono line, the question. */
export function StageMasthead({
  title,
  dateline,
  prompt,
  steps,
  label,
}: {
  title: string
  dateline: string
  prompt?: string
  /** The progress bar. Only the Lead gets one: it knows how the case is going. */
  steps?: { number: number; total: number }
  label: string
}) {
  return (
    <section className="section mast masthead" aria-label={label}>
      <span className="rule-red" aria-hidden="true" />
      <h1 className="display">{title}</h1>
      <p className="label dateline">{dateline}</p>
      {prompt && <p className="challenge">{prompt}</p>}
      {steps && (
        <ol className="steps" aria-hidden="true">
          {Array.from({ length: steps.total }, (_, i) => (
            <li key={i} className={i < steps.number ? 'is-done' : undefined} />
          ))}
        </ol>
      )}
    </section>
  )
}
