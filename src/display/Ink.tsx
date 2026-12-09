/**
 * How a note's words are drawn. At rest: plain text. While a note is being written, rubbed out or thrown away, the
 * words are split into letters (`.dk-ch`) that the desk's motion uncovers, fades or paints onto the crumpling paper.
 *
 * - `letters`: every letter visible (about to be rubbed out, scribbled over or thrown away).
 * - `unwritten`: every letter hidden until the pen uncovers it.
 * - `struck`: visible and crossed out (a post-it being rewritten).
 *
 * The split letters are hidden from assistive technology, which always gets the note's current words (`spoken`);
 * the desk announces the change once.
 */
export type InkMode = 'plain' | 'letters' | 'unwritten' | 'struck'

export function Ink({ text, mode, spoken = text }: { text: string; mode: InkMode; spoken?: string }) {
  if (mode === 'plain') return <>{text}</>
  const words = text.split(' ')
  return (
    <>
      <span className={`dk-ink dk-ink--${mode}`} aria-hidden="true">
        {words.map((word, w) => (
          <span key={w}>
            {w > 0 && ' '}
            <span className="dk-w">
              {[...word].map((c, i) => (
                <span className="dk-ch" key={i}>
                  {c}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
