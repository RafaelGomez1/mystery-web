/**
 * How a note's words are drawn. At rest: plain text. While a note is being written, rubbed out or thrown away, every
 * word is an element of its own (`.dk-w`), so that the desk's motion can tell which words share a line (handwriting.ts).
 *
 * - `words`: visible (about to be rubbed out, struck through or thrown away).
 * - `unwritten`: hidden until the pen writes them.
 *
 * The split words are hidden from assistive technology, which always gets the note's current words (`spoken`);
 * the desk announces the change once.
 */
export type InkMode = 'plain' | 'words' | 'unwritten'

export function Ink({ text, mode, spoken = text }: { text: string; mode: InkMode; spoken?: string }) {
  if (mode === 'plain') return <>{text}</>
  return (
    <>
      <span className={`dk-ink dk-ink--${mode}`} aria-hidden="true">
        {text.split(' ').map((word, i) => (
          <span key={i}>
            {i > 0 && ' '}
            <span className="dk-w">{word}</span>
          </span>
        ))}
      </span>
      <span className="sr-only">{spoken}</span>
    </>
  )
}
